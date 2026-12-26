package com.odolog.app.account;

import com.odolog.app.account.dto.request.AccountRestoreRequest;
import com.odolog.app.account.dto.response.AccountRestoreResponse;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.validation.CurrencyCode;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.common.validation.InputText;
import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.CustomServiceTypeRepository;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceInterval;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.renewal.RenewalRepository;
import com.odolog.app.renewal.domain.Renewal;
import com.odolog.app.user.UserService;
import com.odolog.app.user.UserToday;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.Powertrain;
import com.odolog.app.vehicle.domain.Vehicle;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 내보낸 JSON 복원. 내보내기의 짝
 * 같은 번호판이면 기록만 추가, 차량 정보는 유지
 * 같은 기록은 건너뜀. 두 번 넣어도 두 배가 되지 않게
 * 하나라도 실패하면 전체 롤백
 */
@Service
@Transactional(readOnly = true)
public class AccountRestoreService {

    /** 한 파일의 차량 수 상한 */
    static final int MAX_VEHICLES = 50;
    /** 차량 하나의 정비·주유·지출 각각의 상한 */
    static final int MAX_RECORDS_PER_KIND = 5_000;
    /** 파일 하나의 기록 총량 상한. 차량별 상한만으로는 50대 × 1만 건이 한 트랜잭션 */
    static final int MAX_TOTAL_RECORDS = 20_000;

    private final UserService userService;
    private final VehicleRepository vehicleRepository;
    private final MaintenanceRecordRepository maintenanceRecordRepository;
    private final ServiceIntervalRepository serviceIntervalRepository;
    private final FuelRecordRepository fuelRecordRepository;
    private final ExpenseRepository expenseRepository;
    private final RenewalRepository renewalRepository;
    private final CustomServiceTypeRepository customServiceTypeRepository;
    private final UserToday userToday;

    public AccountRestoreService(UserService userService,
                                 VehicleRepository vehicleRepository,
                                 MaintenanceRecordRepository maintenanceRecordRepository,
                                 ServiceIntervalRepository serviceIntervalRepository,
                                 FuelRecordRepository fuelRecordRepository,
                                 ExpenseRepository expenseRepository,
                                 RenewalRepository renewalRepository,
                                 CustomServiceTypeRepository customServiceTypeRepository,
                                 UserToday userToday) {
        this.userService = userService;
        this.vehicleRepository = vehicleRepository;
        this.maintenanceRecordRepository = maintenanceRecordRepository;
        this.serviceIntervalRepository = serviceIntervalRepository;
        this.fuelRecordRepository = fuelRecordRepository;
        this.expenseRepository = expenseRepository;
        this.renewalRepository = renewalRepository;
        this.customServiceTypeRepository = customServiceTypeRepository;
        this.userToday = userToday;
    }

    @Transactional
    public AccountRestoreResponse restore(Long userId, AccountRestoreRequest request) {
        // 가장 먼저 잠금. 같은 파일을 동시에 두 번 넣어도 두 번째는 첫 번째가 넣은 기록을 보고 건너뜀
        User owner = userService.findByIdForUpdate(userId);
        // 있던 차량도 기록을 읽기 전에 한 번에 잠금. 루프 안에서 잠그면 뒤쪽 차량은 앞선 조회의 스냅숏에 묶임
        vehicleRepository.findLockedByOwnerId(userId);
        rejectOversized(request);
        rejectOutOfRangeDates(userToday.of(owner), request);

        Tally tally = new Tally();
        // 종류를 먼저. 기록이 이름으로 가리킴
        Map<String, CustomServiceType> serviceTypes = restoreServiceTypes(owner, request.customServiceTypes(), tally);
        for (AccountRestoreRequest.VehicleData data : request.vehicles()) {
            restoreVehicle(userId, owner, data, serviceTypes, tally);
        }

        return new AccountRestoreResponse(tally.addedVehicles, tally.addedMaintenance, tally.addedFuel,
                tally.mergedVehicles, tally.skipped, tally.addedIntervals, tally.addedExpenses, tally.addedRenewals,
                tally.addedServiceTypes);
    }

    /**
     * 만든 정비 종류. 같은 이름(DB 정렬 규칙)이 있으면 그것을 쓰고 주기는 건드리지 않음
     * 돌려주는 열쇠는 파일의 이름을 정리한 값. 기록의 이름도 같은 정리로 찾음
     */
    private Map<String, CustomServiceType> restoreServiceTypes(
            User owner, List<AccountRestoreRequest.ServiceTypeData> types, Tally tally) {
        Map<String, CustomServiceType> byName = new HashMap<>();
        if (types.isEmpty()) {
            return byName;
        }
        // 만들기와 같은 상한. 사용자 행을 잠근 뒤라 한 번 센 값에 더해 감
        long owned = customServiceTypeRepository.countByOwnerId(owner.getId());
        for (AccountRestoreRequest.ServiceTypeData data : types) {
            String name = InputText.required(data.name(), "customServiceTypes.name");
            if (byName.containsKey(name)) {
                continue;
            }
            CustomServiceType type = customServiceTypeRepository.findByOwnerIdAndName(owner.getId(), name)
                    .orElse(null);
            if (type == null) {
                // 등록과 같은 규칙. 주기 없는 종류는 다음 정비를 말할 수 없음
                if (data.intervalKm() == null && data.intervalMonths() == null) {
                    throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED,
                            "customServiceTypes.intervalKm: 주기를 km·개월 중 하나 이상 적어야 합니다.",
                            "customServiceTypes.intervalKm");
                }
                if (owned >= InputLimits.MAX_CUSTOM_SERVICE_TYPES) {
                    throw tooLarge("정비 종류는 " + InputLimits.MAX_CUSTOM_SERVICE_TYPES + "개까지 만들 수 있습니다");
                }
                type = customServiceTypeRepository.save(
                        new CustomServiceType(owner, name, data.intervalKm(), data.intervalMonths()));
                owned++;
                tally.addedServiceTypes++;
            }
            byName.put(name, type);
        }
        return byName;
    }

    /** 기록이 가리킨 만든 종류(정리한 이름). 파일의 종류 목록에 없으면 이미 있는 같은 이름에서, 그래도 없으면 null */
    private CustomServiceType serviceTypeOf(User owner, String name, Map<String, CustomServiceType> serviceTypes) {
        if (name == null) {
            return null;
        }
        return serviceTypes.computeIfAbsent(name,
                key -> customServiceTypeRepository.findByOwnerIdAndName(owner.getId(), key).orElse(null));
    }

    /** 차량 하나. 같은 번호판이면 찾은 차에, 없으면 새로 만들어 기록·주기 추가 */
    private void restoreVehicle(Long userId, User owner, AccountRestoreRequest.VehicleData data,
                                Map<String, CustomServiceType> serviceTypes, Tally tally) {
        String plateNumber = InputText.plateNumber(data.plateNumber(), "plateNumber");
        // 같은 차인지는 DB 정렬 규칙으로. 파일 안에서 앞서 만든 차도 찾음(IDENTITY 라 저장 즉시 INSERT)
        Vehicle vehicle = vehicleRepository.findLockedByOwnerIdAndPlateNumber(userId, plateNumber).orElse(null);
        boolean created = vehicle == null;

        if (created) {
            vehicle = vehicleRepository.save(new Vehicle(owner, plateNumber,
                    InputText.required(data.manufacturer(), "manufacturer"),
                    InputText.required(data.modelName(), "modelName"),
                    data.modelYear()));
            vehicle.changeColor(data.color());
            if (data.customColor() != null) {
                vehicle.changeCustomColor(data.customColor());
            }
            if (data.powertrain() != null) {
                vehicle.changePowertrain(data.powertrain());
            }
            // 등록과 같은 규칙. 전기차의 유종은 버림(내보낸 파일에는 없는 조합)
            if (vehicle.getPowertrain() != Powertrain.ELECTRIC) {
                vehicle.changeFuelType(data.fuelType());
            }
            vehicle.changeBodyType(data.bodyType());
            tally.addedVehicles++;
        }

        // 이번에 실제로 넣은 기록 중 가장 큰 주행거리. 있던 차량은 이것만 따라 올림
        int addedBefore = tally.added();
        int addedHighest = Math.max(
                restoreMaintenance(owner, vehicle, data.maintenanceRecords(), serviceTypes, tally),
                restoreFuel(vehicle, created, data.fuelRecords(), tally));
        restoreIntervals(vehicle, data.serviceIntervals(), tally);
        restoreExpenses(vehicle, data.expenses(), tally);
        restoreRenewals(vehicle, data.renewals(), tally);

        // 있던 차량은 실제로 무언가 붙였을 때만 셈. 전부 건너뛴 차까지 세면 "기록만 붙였습니다" 가 거짓
        if (!created && tally.added() > addedBefore) {
            tally.mergedVehicles++;
        }

        // 기록 추가 후 한 번만. 새 차량은 파일의 차량 값 그대로(기록보다 작으면 원래 계정에서 정정해 낮춘 값)
        // 있던 차량은 넣은 기록만 따라 올림. 파일의 차량 값·건너뛴 기록은 손으로 낮춘 주행거리를 되살림
        vehicle.liftOdometerTo(created ? data.odometer() : addedHighest);
    }

    /** 정비 기록 추가. 넣은 기록 중 가장 큰 주행거리 반환(없으면 0) */
    private int restoreMaintenance(User owner, Vehicle vehicle, List<AccountRestoreRequest.MaintenanceData> records,
                                   Map<String, CustomServiceType> serviceTypes, Tally tally) {
        // 가져오기 전에 있던 기록의 열쇠와 개수. 건별 조회 시 기록 수만큼 쿼리
        // 파일 안의 기록끼리는 비교하지 않음. 같은 날·같은 주행거리의 서로 다른 기록이 사라짐
        Map<String, Integer> existing = new HashMap<>();
        for (MaintenanceRecord record : maintenanceRecordRepository
                .findByVehicleIdOrderByServiceDateDescIdDesc(vehicle.getId())) {
            existing.merge(RestoreKeys.of(record), 1, Integer::sum);
        }

        int highest = 0;
        for (AccountRestoreRequest.MaintenanceData record : inInsertOrder(records)) {
            String currency = currencyOf(record.currency());
            String typeName = InputText.optional(record.customType());
            CustomServiceType customType = serviceTypeOf(owner, typeName, serviceTypes);
            // 종류를 못 찾으면 종류를 지울 때처럼 이름을 설명으로. 말없이 버리면 이름 없는 기타가 됨
            String description = InputText.optional(record.description());
            if (typeName != null && customType == null) {
                description = MaintenanceRecord.describedWith(typeName, description);
            }
            if (consume(existing, RestoreKeys.of(record, customType == null ? null : customType.getName(),
                    currency, description))) {
                tally.skipped++;
                continue;
            }

            maintenanceRecordRepository.save(new MaintenanceRecord(vehicle, record.type(), customType,
                    description, record.cost(), currency,
                    record.serviceOdometer(), record.serviceDate()));
            tally.addedMaintenance++;
            if (record.serviceOdometer() != null) {
                highest = Math.max(highest, record.serviceOdometer());
            }
        }
        return highest;
    }

    /** 주유 기록 추가. 넣은 기록 중 가장 큰 주행거리 반환(없으면 0) */
    private int restoreFuel(Vehicle vehicle, boolean created, List<AccountRestoreRequest.FuelData> records,
                            Tally tally) {
        Map<String, Integer> existing = new HashMap<>();
        for (FuelRecord record : fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(vehicle.getId())) {
            existing.merge(RestoreKeys.of(record), 1, Integer::sum);
        }

        // 기준점은 차량·에너지마다 하나. 옛 파일에 여럿이면 주행거리가 가장 큰(최근) 것만. 요약도 최근 것을 씀
        Map<Energy, AccountRestoreRequest.FuelData> latestResetPoints = new EnumMap<>(Energy.class);
        for (AccountRestoreRequest.FuelData record : records) {
            AccountRestoreRequest.FuelData latest = latestResetPoints.get(record.energyOrFuel());
            if (record.resetPoint() && (latest == null || record.odometer() >= latest.odometer())) {
                latestResetPoints.put(record.energyOrFuel(), record);
            }
        }

        int highest = 0;
        for (AccountRestoreRequest.FuelData record : records) {
            String currency = currencyOf(record.currency());
            if (consume(existing, RestoreKeys.of(record, currency))) {
                tally.skipped++;
                continue;
            }

            // 기준점은 생성자에 없어 별도 지정. 새 차량만, 있던 차량은 지금의 연비 기준 유지
            // 동력과 맞는지는 보지 않음. 동력을 바꾸기 전에 적은 기록도 그대로 돌아와야 함
            FuelRecord fuel = new FuelRecord(vehicle, record.energyOrFuel(), record.fueledAt(), record.odometer(),
                    record.amount(), record.totalCost(), currency, InputText.optional(record.memo()));
            fuel.changeResetPoint(created && record == latestResetPoints.get(record.energyOrFuel()));
            fuel.changeFullTank(!Boolean.FALSE.equals(record.fullTank()));
            if (record.energyOrFuel() == Energy.FUEL) {
                fuel.changeFuelType(record.fuelType());
            }

            fuelRecordRepository.save(fuel);
            tally.addedFuel++;
            highest = Math.max(highest, record.odometer());
        }
        return highest;
    }

    /** 지출 추가. 주행거리가 없어 차량 값은 건드리지 않음 */
    private void restoreExpenses(Vehicle vehicle, List<AccountRestoreRequest.ExpenseData> expenses, Tally tally) {
        Map<String, Integer> existing = new HashMap<>();
        for (Expense expense : expenseRepository.findByVehicleId(vehicle.getId())) {
            existing.merge(RestoreKeys.of(expense), 1, Integer::sum);
        }

        for (AccountRestoreRequest.ExpenseData expense : expenses) {
            String currency = currencyOf(expense.currency());
            if (consume(existing, RestoreKeys.of(expense, currency))) {
                tally.skipped++;
                continue;
            }

            expenseRepository.save(new Expense(vehicle, expense.category(), expense.amount(), currency,
                    expense.expenseDate(), InputText.optional(expense.memo())));
            tally.addedExpenses++;
        }
    }

    /** 일정 추가. 마감일은 파일 값 그대로(지난 마감도 그대로 지남으로 보임) */
    private void restoreRenewals(Vehicle vehicle, List<AccountRestoreRequest.RenewalData> renewals, Tally tally) {
        Map<String, Integer> existing = new HashMap<>();
        for (Renewal renewal : renewalRepository.findByVehicleIdOrderByDueDateAscIdAsc(vehicle.getId())) {
            existing.merge(RestoreKeys.of(renewal), 1, Integer::sum);
        }

        for (AccountRestoreRequest.RenewalData renewal : renewals) {
            String name = Renewal.cleanName(renewal.kind(), renewal.name());
            if (consume(existing, RestoreKeys.of(renewal, name))) {
                tally.skipped++;
                continue;
            }

            renewalRepository.save(new Renewal(vehicle, renewal.kind(), name, renewal.dueDate(),
                    renewal.repeatMonths()));
            tally.addedRenewals++;
        }
    }

    /**
     * 이미 있던 같은 기록이 남았으면 하나 써 버리고 true
     * 개수로 셈. 같은 기록 둘 중 하나를 지운 계정에 백업을 넣으면 지운 하나가 돌아오게
     */
    private static boolean consume(Map<String, Integer> existing, String key) {
        Integer left = existing.get(key);
        if (left == null) {
            return false;
        }
        if (left == 1) {
            existing.remove(key);
        } else {
            existing.put(key, left - 1);
        }
        return true;
    }

    /** 차량별 주기 추가. 이미 설정된 종류는 유지 */
    private void restoreIntervals(Vehicle vehicle, List<AccountRestoreRequest.IntervalData> intervals,
                                  Tally tally) {
        Set<ServiceType> settled = new HashSet<>();
        for (ServiceInterval interval : serviceIntervalRepository.findByVehicleId(vehicle.getId())) {
            settled.add(interval.getType());
        }

        for (AccountRestoreRequest.IntervalData interval : intervals) {
            // 빈 항목 먼저 거름. 순서가 반대면 빈 항목이 같은 종류의 뒤 항목을 막음
            if (interval.intervalKm() == null && interval.intervalMonths() == null) {
                continue;
            }
            if (!settled.add(interval.type())) {
                continue;
            }

            serviceIntervalRepository.save(new ServiceInterval(vehicle, interval.type(),
                    interval.intervalKm(), interval.intervalMonths()));
            tally.addedIntervals++;
        }
    }

    /** 상한 셋을 한 코드로. 화면이 어떤 상한인지 문구로 밝힘 */
    private void rejectOversized(AccountRestoreRequest request) {
        if (request.vehicles().size() > MAX_VEHICLES) {
            throw tooLarge("차량 " + MAX_VEHICLES + "대까지 가져올 수 있습니다: " + request.vehicles().size());
        }
        int total = 0;
        for (AccountRestoreRequest.VehicleData data : request.vehicles()) {
            if (data.maintenanceRecords().size() > MAX_RECORDS_PER_KIND
                    || data.fuelRecords().size() > MAX_RECORDS_PER_KIND
                    || data.expenses().size() > MAX_RECORDS_PER_KIND
                    || data.renewals().size() > MAX_RECORDS_PER_KIND) {
                throw tooLarge("차량 하나에 정비·주유·지출·일정 각 " + MAX_RECORDS_PER_KIND + "건까지 가져올 수 있습니다");
            }
            total += data.maintenanceRecords().size() + data.fuelRecords().size() + data.expenses().size()
                    + data.renewals().size();
        }
        if (total > MAX_TOTAL_RECORDS) {
            throw tooLarge("한 파일에 기록 " + MAX_TOTAL_RECORDS + "건까지 가져올 수 있습니다: " + total);
        }
    }

    private static InvalidRequestException tooLarge(String message) {
        return new InvalidRequestException(ErrorCode.IMPORT_TOO_LARGE, message);
    }

    /** 저장 전에 전부 검사. 하나라도 범위 밖(미래·1900년 이전)이면 아무것도 안 들어감. 오늘은 한 번만 계산 */
    private void rejectOutOfRangeDates(LocalDate today, AccountRestoreRequest request) {
        for (AccountRestoreRequest.VehicleData data : request.vehicles()) {
            for (AccountRestoreRequest.MaintenanceData record : data.maintenanceRecords()) {
                UserToday.rejectOutOfRange(today, record.serviceDate(), "maintenanceRecords.serviceDate");
            }
            for (AccountRestoreRequest.FuelData record : data.fuelRecords()) {
                UserToday.rejectOutOfRange(today, record.fueledAt(), "fuelRecords.fueledAt");
            }
            for (AccountRestoreRequest.ExpenseData expense : data.expenses()) {
                UserToday.rejectOutOfRange(today, expense.expenseDate(), "expenses.expenseDate");
            }
            // 일정은 앞날이 정상. 범위만
            for (AccountRestoreRequest.RenewalData renewal : data.renewals()) {
                Renewal.rejectOutOfRange(today, renewal.dueDate(), "renewals.dueDate");
            }
        }
    }

    /** 파일의 통화. 칸 없는 옛 파일은 원화, 지금 사용자 설정이 아님 */
    private String currencyOf(String code) {
        if (code == null) {
            return CurrencyCode.LEGACY;
        }
        if (!CurrencyCode.isKnown(code)) {
            throw new InvalidRequestException(ErrorCode.UNSUPPORTED_CURRENCY,
                    "currency: 지원하지 않는 통화입니다: " + code, "currency");
        }
        return code;
    }

    /**
     * 정비는 날짜 오름차순으로 넣음. 내보낸 파일은 최신순이라 그대로 넣으면 id 가 뒤집혀
     * 같은 날 두 건 중 "나중 것" 이 바뀌고 다음 정비 계산이 달라짐
     * 같은 날짜끼리는 파일 순서를 거꾸로(내보내기의 id 내림차순 → 오름차순)
     */
    private List<AccountRestoreRequest.MaintenanceData> inInsertOrder(
            List<AccountRestoreRequest.MaintenanceData> records) {
        List<AccountRestoreRequest.MaintenanceData> ordered = new ArrayList<>(records);
        Collections.reverse(ordered);
        ordered.sort(Comparator.comparing(AccountRestoreRequest.MaintenanceData::serviceDate));
        return ordered;
    }

    /** 결과 집계. 응답의 아홉 수 */
    private static final class Tally {
        private int addedVehicles;
        private int mergedVehicles;
        private int addedMaintenance;
        private int addedFuel;
        private int skipped;
        private int addedIntervals;
        private int addedExpenses;
        private int addedRenewals;
        private int addedServiceTypes;

        /** 차량에 실제로 붙인 것의 합. 병합 차량 판정용. 만든 종류는 차량에 붙지 않아 제외 */
        private int added() {
            return addedMaintenance + addedFuel + addedIntervals + addedExpenses + addedRenewals;
        }
    }
}
