package com.odolog.app.summary;

import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.fuel.domain.FuelEfficiency;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.NextService;
import com.odolog.app.maintenance.domain.ServiceInterval;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.renewal.RenewalRepository;
import com.odolog.app.renewal.domain.Renewal;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.CategoryCost;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.MonthlyCost;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.RecentActivity;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.RoadService;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.TypeCost;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.UpcomingRenewal;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.UpcomingService;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.VehicleLine;
import com.odolog.app.summary.dto.response.HomeSummaryResponse;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.DrivingPace;
import com.odolog.app.vehicle.domain.Vehicle;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 홈 요약. vehicle·maintenance·fuel·expense·renewal 을 읽는 조회 전용 조율 층
 * 집계에는 비즈니스 규칙이 필요 없어 리포지토리 주입
 */
@Service
@Transactional(readOnly = true)
public class HomeSummaryService {

    private static final int MONTHS_SHOWN = 12;
    private static final int RECENT_LIMIT = 5;
    private static final int UPCOMING_LIMIT = 5;

    private final VehicleRepository vehicleRepository;
    private final MaintenanceRecordRepository maintenanceRecordRepository;
    private final ServiceIntervalRepository serviceIntervalRepository;
    private final FuelRecordRepository fuelRecordRepository;
    private final ExpenseRepository expenseRepository;
    private final RenewalRepository renewalRepository;

    public HomeSummaryService(VehicleRepository vehicleRepository,
                              MaintenanceRecordRepository maintenanceRecordRepository,
                              ServiceIntervalRepository serviceIntervalRepository,
                              FuelRecordRepository fuelRecordRepository,
                              ExpenseRepository expenseRepository,
                              RenewalRepository renewalRepository) {
        this.vehicleRepository = vehicleRepository;
        this.maintenanceRecordRepository = maintenanceRecordRepository;
        this.serviceIntervalRepository = serviceIntervalRepository;
        this.fuelRecordRepository = fuelRecordRepository;
        this.expenseRepository = expenseRepository;
        this.renewalRepository = renewalRepository;
    }

    /** currency: 합계에 넣을 통화(사용자 설정). 다른 통화 기록은 금액 합계에서만 제외 */
    public HomeSummaryResponse summarize(Long ownerId, LocalDate today, String currency) {
        // 쿼리 6번(차량·정비·주유·지출·주기·일정)
        List<Vehicle> vehicles = vehicleRepository.findAllAccessibleBy(ownerId);
        List<MaintenanceRecord> records =
                maintenanceRecordRepository.findAllAccessibleBy(ownerId);
        List<FuelRecord> fuels = fuelRecordRepository.findAllAccessibleBy(ownerId);
        List<Expense> expenses = expenseRepository.findAllAccessibleBy(ownerId);

        // 통화가 다른 금액은 더할 수 없음. 건수·연비·지남은 전체 기준
        // 금액이 빈 기록은 통화와 무관하게 남김. 빼면 월별·종류별 건수에서 말없이 사라짐
        List<MaintenanceRecord> pricedRecords = records.stream()
                .filter(record -> record.getCost() == null || currency.equals(record.getCurrency()))
                .toList();
        List<FuelRecord> pricedFuels = fuels.stream()
                .filter(record -> record.getTotalCost() == null || currency.equals(record.getCurrency()))
                .toList();
        // 지출은 금액이 늘 있어 통화로만 거름
        List<Expense> pricedExpenses = expenses.stream()
                .filter(expense -> currency.equals(expense.getCurrency()))
                .toList();
        // 금액이 비어 있는 기록은 빼지 않았으므로 세지 않음
        int otherCurrency = (int) (records.stream()
                .filter(record -> record.getCost() != null && !currency.equals(record.getCurrency())).count()
                + fuels.stream()
                .filter(record -> record.getTotalCost() != null && !currency.equals(record.getCurrency())).count()
                + (expenses.size() - pricedExpenses.size()));

        long maintenanceCost = pricedRecords.stream().mapToLong(MaintenanceRecord::costOrZero).sum();
        // 금액을 안 적은 기록은 합계에서 0
        long fuelCost = pricedFuels.stream().mapToLong(FuelRecord::totalCostOrZero).sum();
        long expenseCost = pricedExpenses.stream().mapToLong(Expense::getAmount).sum();

        List<ServiceInterval> overrides = serviceIntervalRepository.findAllAccessibleBy(ownerId);
        // 차량마다 한 번 계산해 차량 줄과 다가오는 정비가 같이 씀
        Map<Long, List<NextService>> nextByVehicle = new LinkedHashMap<>();
        for (Vehicle vehicle : vehicles) {
            List<MaintenanceRecord> mine = recordsOf(records, vehicle.getId());
            DrivingPace pace = DrivingPace.of(readings(mine, fuelsOf(fuels, vehicle.getId())), today).orElse(null);
            nextByVehicle.put(vehicle.getId(), NextService.of(mine,
                    intervalsOf(overrides, vehicle.getId()), vehicle.getOdometer(), today, pace));
        }
        List<UpcomingService> upcoming = upcoming(vehicles, nextByVehicle, today);
        // 마감 이른 순으로 읽음. 지난 것이 자연히 먼저
        List<Renewal> renewals = renewalRepository.findAllAccessibleBy(ownerId);

        return new HomeSummaryResponse(
                vehicles.size(),
                vehicles.stream().mapToLong(Vehicle::getOdometer).sum(),
                records.size() + fuels.size() + expenses.size(),
                currency,
                otherCurrency,
                maintenanceCost + fuelCost + expenseCost,
                maintenanceCost,
                fuelCost,
                expenseCost,
                monthly(pricedRecords, pricedFuels, pricedExpenses, today),
                byType(pricedRecords),
                byCategory(pricedExpenses),
                vehicleLines(ownerId, vehicles, records, fuels, nextByVehicle, today),
                recent(records, fuels, expenses, vehicles),
                upcoming.stream().limit(UPCOMING_LIMIT).toList(),
                upcoming.size(),
                renewalLines(renewals, vehicles, today),
                renewals.size());
    }

    /** 빈 달도 0 으로 채움. 가로축 등간격 유지 */
    private List<MonthlyCost> monthly(List<MaintenanceRecord> records, List<FuelRecord> fuels,
                                      List<Expense> expenses, LocalDate today) {
        record Bucket(long maintenance, long fuel, long expense, int count) {
        }
        Bucket empty = new Bucket(0, 0, 0, 0);

        Map<YearMonth, Bucket> buckets = new LinkedHashMap<>();
        for (MaintenanceRecord record : records) {
            YearMonth key = YearMonth.from(record.getServiceDate());
            Bucket bucket = buckets.getOrDefault(key, empty);
            buckets.put(key, new Bucket(bucket.maintenance() + record.costOrZero(), bucket.fuel(),
                    bucket.expense(), bucket.count() + 1));
        }
        for (FuelRecord record : fuels) {
            YearMonth key = YearMonth.from(record.getFueledAt());
            Bucket bucket = buckets.getOrDefault(key, empty);
            buckets.put(key, new Bucket(bucket.maintenance(),
                    bucket.fuel() + record.totalCostOrZero(), bucket.expense(), bucket.count() + 1));
        }
        for (Expense expense : expenses) {
            YearMonth key = YearMonth.from(expense.getExpenseDate());
            Bucket bucket = buckets.getOrDefault(key, empty);
            buckets.put(key, new Bucket(bucket.maintenance(), bucket.fuel(),
                    bucket.expense() + expense.getAmount(), bucket.count() + 1));
        }

        List<MonthlyCost> monthly = new ArrayList<>(MONTHS_SHOWN);
        YearMonth start = YearMonth.from(today).minusMonths(MONTHS_SHOWN - 1L);
        for (int i = 0; i < MONTHS_SHOWN; i++) {
            YearMonth month = start.plusMonths(i);
            Bucket bucket = buckets.getOrDefault(month, empty);
            monthly.add(new MonthlyCost(month.toString(),
                    bucket.maintenance() + bucket.fuel() + bucket.expense(),
                    bucket.maintenance(), bucket.fuel(), bucket.expense(), bucket.count()));
        }
        return monthly;
    }

    /** 기록 있는 종류만. 만든 종류는 종류마다 따로(공개 id 로 묶음) */
    private List<TypeCost> byType(List<MaintenanceRecord> records) {
        record Key(ServiceType type, String customId, String customName) {
        }
        Map<Key, long[]> sums = new LinkedHashMap<>();
        for (MaintenanceRecord record : records) {
            Key key = record.getCustomType() == null
                    ? new Key(record.getType(), null, null)
                    : new Key(ServiceType.OTHER, record.getCustomType().getPublicId(), record.getCustomType().getName());
            long[] entry = sums.computeIfAbsent(key, ignored -> new long[3]);
            entry[0] += record.costOrZero();
            entry[1]++;
            if (record.getCost() != null) {
                entry[2]++;
            }
        }

        return sums.entrySet().stream()
                .map(entry -> new TypeCost(entry.getKey().type(), entry.getValue()[0],
                        (int) entry.getValue()[1], (int) entry.getValue()[2], entry.getKey().customName()))
                // 같은 금액이면 종류 선언 순, 만든 종류는 이름 순
                .sorted(Comparator.comparingLong(TypeCost::cost).reversed()
                        .thenComparing(TypeCost::type)
                        .thenComparing(TypeCost::customTypeName, Comparator.nullsFirst(Comparator.naturalOrder())))
                .toList();
    }

    /** 기록 있는 지출 종류만, 금액 내림차순 */
    private List<CategoryCost> byCategory(List<Expense> expenses) {
        Map<ExpenseCategory, long[]> sums = new EnumMap<>(ExpenseCategory.class);
        for (Expense expense : expenses) {
            long[] entry = sums.computeIfAbsent(expense.getCategory(), key -> new long[2]);
            entry[0] += expense.getAmount();
            entry[1]++;
        }

        return sums.entrySet().stream()
                .map(entry -> new CategoryCost(entry.getKey(), entry.getValue()[0], (int) entry.getValue()[1]))
                .sorted(Comparator.comparingLong(CategoryCost::cost).reversed())
                .toList();
    }

    /** 한 번 읽어 차량별로 분배. 차량별 조회 방지 */
    private List<ServiceInterval> intervalsOf(List<ServiceInterval> all, Long vehicleId) {
        return all.stream()
                .filter(interval -> interval.getVehicle().getId().equals(vehicleId))
                .toList();
    }

    /** 한 차량의 정비 이력. getId() 는 LAZY 프록시 초기화 없이 조회 */
    private List<MaintenanceRecord> recordsOf(List<MaintenanceRecord> records, Long vehicleId) {
        return records.stream()
                .filter(record -> record.getVehicle().getId().equals(vehicleId))
                .toList();
    }

    /** 일정 앞 5건. 차량 이름은 이미 읽은 목록에서(LAZY 프록시 초기화 회피) */
    private List<UpcomingRenewal> renewalLines(List<Renewal> renewals, List<Vehicle> vehicles, LocalDate today) {
        Map<Long, Vehicle> byId = new LinkedHashMap<>();
        for (Vehicle vehicle : vehicles) {
            byId.put(vehicle.getId(), vehicle);
        }
        return renewals.stream()
                .limit(UPCOMING_LIMIT)
                .map(renewal -> {
                    Vehicle vehicle = byId.get(renewal.getVehicle().getId());
                    return new UpcomingRenewal(vehicle.getPublicId(),
                            vehicle.getManufacturer() + " " + vehicle.getModelName(),
                            renewal.getPublicId(), renewal.getKind(), renewal.getName(), renewal.getDueDate(),
                            renewal.getRepeatMonths(), renewal.isOverdue(today), renewal.isDueSoon(today),
                            renewal.remainingDays(today));
                })
                .toList();
    }

    /** 한 차량의 주유 기록 */
    private List<FuelRecord> fuelsOf(List<FuelRecord> fuels, Long vehicleId) {
        return fuels.stream()
                .filter(record -> record.getVehicle().getId().equals(vehicleId))
                .toList();
    }

    /** 하루 평균 주행거리의 재료. 주행거리를 적은 정비와 모든 주유(차량 상세와 같은 재료) */
    private List<DrivingPace.Reading> readings(List<MaintenanceRecord> records, List<FuelRecord> fuels) {
        List<DrivingPace.Reading> readings = new ArrayList<>(records.size() + fuels.size());
        for (MaintenanceRecord record : records) {
            if (record.getServiceOdometer() != null) {
                readings.add(new DrivingPace.Reading(record.getServiceDate(), record.getServiceOdometer()));
            }
        }
        for (FuelRecord fuel : fuels) {
            readings.add(new DrivingPace.Reading(fuel.getFueledAt(), fuel.getOdometer()));
        }
        return readings;
    }

    /** 다음 시점이 있는 정비 전부, 급한 순. 차량 상세의 정렬을 여러 차량에 걸쳐 적용 */
    private List<UpcomingService> upcoming(List<Vehicle> vehicles, Map<Long, List<NextService>> nextByVehicle,
                                           LocalDate today) {
        record Candidate(UpcomingService service, double share) {
        }

        List<Candidate> all = new ArrayList<>();
        for (Vehicle vehicle : vehicles) {
            String name = vehicle.getManufacturer() + " " + vehicle.getModelName();
            for (NextService next : nextByVehicle.get(vehicle.getId())) {
                // 권장 주기가 없는 종류는 알릴 시점이 없음
                if (next.nextOdometer() == null && next.nextDate() == null) {
                    continue;
                }
                all.add(new Candidate(new UpcomingService(
                        vehicle.getPublicId(), name, next.type(), next.overdue(), next.dueSoon(),
                        next.remainingKm(vehicle.getOdometer()),
                        next.remainingDays(today),
                        next.nextOdometer(), next.nextDate(), next.estimatedDate(),
                        next.estimatedDate() == null ? null
                                : (int) ChronoUnit.DAYS.between(today, next.estimatedDate()),
                        next.customType() == null ? null : next.customType().getName()),
                        next.remainingShare(vehicle.getOdometer(), today)));
            }
        }

        // 지남·곧은 주기 중 남은 몫으로(차량 상세와 같은 급함), 나머지는 남은 날이 짧은 순(홈은 "언제"를 보는 자리)
        // 남은 날은 날짜 기준과 예상 날 중 이른 쪽. 둘 다 없으면 나머지의 끝. 같으면 차량 순서·종류 순서 그대로
        Comparator<Candidate> byGroup = Comparator.comparing((Candidate candidate) -> candidate.service().overdue())
                .thenComparing(candidate -> candidate.service().dueSoon()).reversed();
        Comparator<Candidate> withinGroup = (left, right) -> {
            boolean urgent = left.service().overdue() || left.service().dueSoon();
            if (urgent) {
                return Double.compare(left.share(), right.share());
            }
            Integer leftDays = soonerDays(left.service());
            Integer rightDays = soonerDays(right.service());
            int byDays = Comparator.nullsLast(Comparator.<Integer>naturalOrder()).compare(leftDays, rightDays);
            return byDays != 0 ? byDays : Double.compare(left.share(), right.share());
        };
        return all.stream()
                .sorted(byGroup.thenComparing(withinGroup))
                .map(Candidate::service)
                .toList();
    }

    /** 날짜 기준과 예상 날 중 이른 쪽까지 남은 날. 둘 다 없으면 null */
    private static Integer soonerDays(UpcomingService service) {
        Integer days = service.remainingDays();
        Integer estimated = service.estimatedDays();
        if (days == null) {
            return estimated;
        }
        return estimated == null ? days : Math.min(days, estimated);
    }

    private List<VehicleLine> vehicleLines(Long userId, List<Vehicle> vehicles, List<MaintenanceRecord> records,
                                           List<FuelRecord> fuels, Map<Long, List<NextService>> nextByVehicle,
                                           LocalDate today) {
        List<VehicleLine> lines = new ArrayList<>(vehicles.size());

        for (Vehicle vehicle : vehicles) {
            List<MaintenanceRecord> mine = recordsOf(records, vehicle.getId());
            List<FuelRecord> myFuels = fuelsOf(fuels, vehicle.getId());

            List<NextService> next = nextByVehicle.get(vehicle.getId());
            int overdue = (int) next.stream().filter(NextService::overdue).count();
            int dueSoon = (int) next.stream().filter(NextService::dueSoon).count();

            lines.add(new VehicleLine(
                    vehicle.getPublicId(), vehicle.getPlateNumber(), vehicle.getManufacturer(),
                    vehicle.getModelName(),
                    vehicle.getColor() == null ? null : vehicle.getColor().name(),
                    vehicle.getOdometer(),
                    mine.size(),
                    // serviceDate 내림차순이라 첫 줄이 최근
                    mine.isEmpty() ? null : mine.get(0).getServiceDate(),
                    FuelEfficiency.of(Energy.FUEL, myFuels).average(),
                    overdue, dueSoon,
                    vehicle.getPowertrain().name(),
                    FuelEfficiency.of(Energy.ELECTRIC, myFuels).average(),
                    vehicle.getOwner().getId().equals(userId) ? null : vehicle.getOwner().getNickname(),
                    next.stream()
                            // 권장 주기가 없는 종류는 세울 자리가 없음
                            .filter(service -> service.nextOdometer() != null || service.nextDate() != null)
                            .map(service -> new RoadService(service.type(),
                                    service.customType() == null ? null : service.customType().getName(),
                                    service.overdue(), service.dueSoon(),
                                    service.remainingKm(vehicle.getOdometer()), service.remainingDays(today)))
                            .toList()));
        }

        return lines;
    }

    private List<RecentActivity> recent(List<MaintenanceRecord> records, List<FuelRecord> fuels,
                                        List<Expense> expenses, List<Vehicle> vehicles) {
        // 차량 이름은 이미 읽은 목록에서 조회. LAZY 프록시 초기화 회피
        Map<Long, String> names = new LinkedHashMap<>();
        // 숫자 PK → 공개 id
        Map<Long, String> publicIds = new LinkedHashMap<>();
        for (Vehicle vehicle : vehicles) {
            names.put(vehicle.getId(), vehicle.getManufacturer() + " " + vehicle.getModelName());
            publicIds.put(vehicle.getId(), vehicle.getPublicId());
        }

        // 정렬용 숫자 id 보관. 공개 id 는 순서 정보 없음
        record Candidate(RecentActivity activity, long internalId) {
        }

        List<Candidate> all = new ArrayList<>(records.size() + fuels.size() + expenses.size());
        for (MaintenanceRecord record : records) {
            Long vehicleId = record.getVehicle().getId();
            all.add(new Candidate(new RecentActivity("MAINTENANCE", record.getPublicId(),
                    record.getServiceDate(), publicIds.get(vehicleId), names.get(vehicleId),
                    record.getCost() == null ? null : record.getCost().longValue(),
                    record.getCurrency(), record.getType(), null, null,
                    record.getCustomType() == null ? null : record.getCustomType().getName(), null, null),
                    record.getId()));
        }
        for (FuelRecord record : fuels) {
            Long vehicleId = record.getVehicle().getId();
            all.add(new Candidate(new RecentActivity("FUEL", record.getPublicId(),
                    record.getFueledAt(), publicIds.get(vehicleId), names.get(vehicleId),
                    record.getTotalCost() == null ? null : record.getTotalCost().longValue(),
                    record.getCurrency(), null, record.getLiters(), null, null,
                    record.getEnergy().name(), record.getKwh()), record.getId()));
        }
        for (Expense expense : expenses) {
            Long vehicleId = expense.getVehicle().getId();
            all.add(new Candidate(new RecentActivity("EXPENSE", expense.getPublicId(),
                    expense.getExpenseDate(), publicIds.get(vehicleId), names.get(vehicleId),
                    (long) expense.getAmount(), expense.getCurrency(), null, null, expense.getCategory(), null,
                    null, null),
                    expense.getId()));
        }

        return all.stream()
                .sorted(Comparator.comparing((Candidate candidate) -> candidate.activity().date()).reversed()
                        // 같은 날짜면 정비 → 주유 → 지출
                        .thenComparingInt(candidate -> kindOrder(candidate.activity().kind()))
                        // 같은 종류끼리만 id 내림차순. 테이블이 달라 id 끼리 무관
                        .thenComparing(Comparator.comparingLong(Candidate::internalId).reversed()))
                .limit(RECENT_LIMIT)
                .map(Candidate::activity)
                .toList();
    }

    private static int kindOrder(String kind) {
        return switch (kind) {
            case "MAINTENANCE" -> 0;
            case "FUEL" -> 1;
            default -> 2;
        };
    }
}
