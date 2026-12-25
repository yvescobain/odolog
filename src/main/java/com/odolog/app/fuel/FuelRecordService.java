package com.odolog.app.fuel;

import com.odolog.app.common.dto.PageGuard;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.validation.InputText;
import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.fuel.domain.FuelAnomaly;
import com.odolog.app.fuel.domain.FuelEfficiency;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.fuel.domain.FuelSegment;
import com.odolog.app.fuel.dto.request.FuelRecordRegisterRequest;
import com.odolog.app.fuel.dto.request.FuelRecordUpdateRequest;
import com.odolog.app.fuel.dto.response.FuelRecordResponse;
import com.odolog.app.fuel.dto.response.FuelSummaryResponse;
import com.odolog.app.user.UserToday;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.FuelType;
import com.odolog.app.vehicle.domain.Vehicle;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class FuelRecordService {

    /** 추이 점 개수. 월별 차트 12칸과 동일 */
    private static final int TREND_POINTS = 12;

    /** 정렬 고정. sort 파라미터 무시, 연비 계산의 전제 */
    private static final Sort FIXED_SORT = Sort.by(Sort.Direction.DESC, "odometer", "id");

    private final FuelRecordRepository fuelRecordRepository;
    private final VehicleService vehicleService;
    private final UserToday userToday;

    public FuelRecordService(FuelRecordRepository fuelRecordRepository, VehicleService vehicleService,
                             UserToday userToday) {
        this.fuelRecordRepository = fuelRecordRepository;
        this.vehicleService = vehicleService;
        this.userToday = userToday;
    }

    /** 번호 없이. 다시 와도 새 기록 */
    @Transactional
    public FuelRecordResponse register(Long requesterId, String vehicleId, FuelRecordRegisterRequest request) {
        return register(requesterId, vehicleId, request, null);
    }

    /** clientKey 가 이미 있으면 저장하지 않고 처음 기록. 그 사이 고친 값도 그대로 */
    @Transactional
    public FuelRecordResponse register(Long requesterId, String vehicleId,
                                       FuelRecordRegisterRequest request, String clientKey) {
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);
        Long id = vehicle.getId();
        Optional<FuelRecord> already = clientKey == null
                ? Optional.empty() : fuelRecordRepository.findByClientKeyAndVehicleId(clientKey, id);
        if (already.isPresent()) {
            return rowsOf(id).of(already.get(), findPrevious(id, already.get()));
        }
        userToday.rejectOutOfRange(requesterId, request.fueledAt(), "fueledAt");

        // 안 보내면 동력의 기본. 동력이 받지 않는 기록은 400(전기차에 주유)
        Energy energy = request.energy() == null ? Energy.defaultFor(vehicle.getPowertrain()) : request.energy();
        if (!energy.allowedFor(vehicle.getPowertrain())) {
            throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED,
                    "이 차량의 동력으로는 적을 수 없는 기록입니다: " + energy, "energy");
        }

        // 통화는 기록 시점의 사용자 설정
        FuelRecord record = new FuelRecord(
                vehicle, energy, request.fueledAt(), request.odometer(),
                amountOf(energy, request.liters(), request.kwh()), request.totalCost(),
                vehicle.getOwner().getCurrency(), InputText.optional(request.memo()));
        // 덜 채웠다고 밝힌 경우만. 안 보내면 가득. 저장 전에 정해 INSERT 한 번
        record.changeFullTank(!Boolean.FALSE.equals(request.fullTank()));
        changeFuelType(record, request.fuelType());
        record.identifyBy(clientKey);
        record = fuelRecordRepository.save(record);

        // 계기판 값이 더 크면 차량 주행거리도 갱신
        vehicle.liftOdometerTo(request.odometer());

        return rowsOf(id).of(record, findPrevious(id, record));
    }

    /**
     * 페이지당 쿼리 5~6번(차량·페이지·개수·에너지마다 직전 1건·이력 전체). 쪽 안에 짝이 없는 행만 추가 조회
     * 평소 구간·나눠 넣은 묶음은 이력 전체 기준. 페이지마다 판정이 달라지는 문제 방지
     */
    public Page<FuelRecordResponse> findByVehicle(Long requesterId, String vehicleId, Pageable pageable) {
        PageGuard.rejectOverflow(pageable);
        Long id = vehicleService.findAccessibleVehicle(requesterId, vehicleId).getId();

        Page<FuelRecord> page = fuelRecordRepository.findByVehicleId(id,
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), FIXED_SORT));

        List<FuelRecord> items = page.getContent();
        if (items.isEmpty()) {
            return new PageImpl<>(List.of(), page.getPageable(), page.getTotalElements());
        }

        Rows rows = rowsOf(id);

        // 직전은 같은 에너지의 앞 기록. 쪽 안에서 찾고, 없으면(그 에너지의 쪽 안 마지막 행) 한 건 조회
        List<FuelRecordResponse> responses = new ArrayList<>(items.size());
        for (int i = 0; i < items.size(); i++) {
            FuelRecord record = items.get(i);
            FuelRecord previous = null;
            boolean found = false;
            for (int j = i + 1; j < items.size() && !found; j++) {
                if (items.get(j).getEnergy() == record.getEnergy()) {
                    previous = items.get(j);
                    found = true;
                }
            }
            responses.add(rows.of(record, found ? previous : findPrevious(id, record)));
        }

        return new PageImpl<>(responses, page.getPageable(), page.getTotalElements());
    }

    @Transactional
    public FuelRecordResponse update(Long requesterId, String vehicleId, String recordId,
                                     FuelRecordUpdateRequest request) {
        FuelRecord record = findRecordInVehicle(requesterId, vehicleId, recordId);
        userToday.rejectOutOfRange(requesterId, request.fueledAt(), "fueledAt");

        if (request.fueledAt() != null) record.changeFueledAt(request.fueledAt());
        if (request.odometer() != null) {
            record.changeOdometer(request.odometer());
            // 등록과 같은 규칙. 올리기만 하므로 낮춘 정정은 차량 값에 안 닿음(주행거리 카드의 force 경로)
            record.getVehicle().liftOdometerTo(request.odometer());
        }
        // 에너지에 맞는 칸만. 비움이 값보다 우선
        BigDecimal amount = amountOf(record.getEnergy(), request.liters(), request.kwh());
        boolean clearAmount = Boolean.TRUE.equals(
                record.getEnergy() == Energy.ELECTRIC ? request.clearKwh() : request.clearLiters());
        if (clearAmount) {
            record.changeAmount(null);
        } else if (amount != null) {
            record.changeAmount(amount);
        }
        if (Boolean.TRUE.equals(request.clearTotalCost())) {
            record.changeTotalCost(null, record.getCurrency());
        } else if (request.totalCost() != null) {
            record.changeTotalCost(request.totalCost(), record.getVehicle().getOwner().getCurrency());
        }
        if (request.memo() != null) record.changeMemo(InputText.optional(request.memo()));
        if (request.fullTank() != null) record.changeFullTank(request.fullTank());
        if (Boolean.TRUE.equals(request.clearFuelType())) {
            record.changeFuelType(null);
        } else {
            changeFuelType(record, request.fuelType());
        }
        Long id = record.getVehicle().getId();
        if (request.resetPoint() != null) {
            changeResetPoint(id, record, request.resetPoint());
        }

        return rowsOf(id).of(record, findPrevious(id, record));
    }

    /**
     * 기준점은 차량당 하나. 설정·해제 모두 다른 기준점을 지움
     * 남겨 두면 최신 것을 해제하거나 지웠을 때 옛 기준점이 말없이 되살아남
     * 기준점이 아닌 기록의 해제는 할 일 없음. 다른 기준점까지 지우면 연비가 말없이 전체 이력 기준으로 돌아감
     */
    private void changeResetPoint(Long vehicleId, FuelRecord target, boolean resetPoint) {
        if (!resetPoint && !target.isResetPoint()) {
            return;
        }
        // 에너지마다 하나. 주유 기준점이 충전 구간을 끊지 않음
        for (FuelRecord other : fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(vehicleId)) {
            if (other != target && other.getEnergy() == target.getEnergy() && other.isResetPoint()) {
                other.changeResetPoint(false);
            }
        }
        target.changeResetPoint(resetPoint);
    }

    @Transactional
    public void delete(Long requesterId, String vehicleId, String recordId) {
        fuelRecordRepository.delete(findRecordInVehicle(requesterId, vehicleId, recordId));
    }

    /** 한 차량의 주유 기록 전부 삭제. 차량 삭제 조율 전용, 소유 확인은 부르는 쪽 */
    @Transactional
    public void deleteAllOf(Long vehicleId) {
        fuelRecordRepository.deleteByVehicleId(vehicleId);
    }

    public FuelSummaryResponse summary(Long requesterId, String vehicleId) {
        Vehicle vehicle = vehicleService.findAccessibleVehicle(requesterId, vehicleId);
        Long id = vehicle.getId();
        String currency = vehicle.getOwner().getCurrency();

        List<FuelRecord> records = fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(id);
        List<FuelRecord> fuels = FuelSegment.only(Energy.FUEL, records);

        // 건수·비용은 주유·충전 합계, 주유량은 주유만. 초기화 대상은 연비만
        // 비용은 사용자 통화만. 다른 통화는 더할 수 없어 건수만 공개
        // 하나도 안 적었으면 null. 0 은 "0원·0L 을 넣었다"는 다른 사실
        Long totalCost = null;
        int otherCurrency = 0;
        BigDecimal totalLiters = null;
        for (FuelRecord record : records) {
            if (record.getTotalCost() != null) {
                if (currency.equals(record.getCurrency())) {
                    totalCost = (totalCost == null ? 0L : totalCost) + record.getTotalCost();
                } else {
                    // 금액이 비어 있으면 뺀 것이 없어 세지 않음
                    otherCurrency++;
                }
            }
            if (record.getLiters() != null) {
                totalLiters = totalLiters == null ? record.getLiters() : totalLiters.add(record.getLiters());
            }
        }

        FuelEfficiency efficiency = FuelEfficiency.of(Energy.FUEL, records);

        // 주행은 기록·주유량·비용과 같은 전체 기준. 초기화·제외 구간과 무관(B-77)
        Integer totalDistance = records.size() < 2 ? null
                : records.get(records.size() - 1).getOdometer() - records.get(0).getOdometer();

        // 빠진 구간 수는 평균에서 뺀 개수 그대로 사용
        return new FuelSummaryResponse(records.size(), totalCost, currency, otherCurrency, totalLiters,
                totalDistance, efficiency.average(), latestId(fuels), resetPointId(fuels),
                efficiency.missingSegments(), efficiency.excludedSegments(),
                trend(Energy.FUEL, records), electricSummary(records));
    }

    /** 충전만의 요약. 이미 읽은 records 재사용 */
    private FuelSummaryResponse.ElectricSummary electricSummary(List<FuelRecord> records) {
        List<FuelRecord> charges = FuelSegment.only(Energy.ELECTRIC, records);
        BigDecimal totalKwh = null;
        for (FuelRecord charge : charges) {
            if (charge.getKwh() != null) {
                totalKwh = totalKwh == null ? charge.getKwh() : totalKwh.add(charge.getKwh());
            }
        }
        FuelEfficiency efficiency = FuelEfficiency.of(Energy.ELECTRIC, records);
        return new FuelSummaryResponse.ElectricSummary(charges.size(), totalKwh, efficiency.average(),
                latestId(charges), resetPointId(charges),
                efficiency.missingSegments(), efficiency.excludedSegments(), trend(Energy.ELECTRIC, records));
    }

    private static List<FuelSummaryResponse.TrendPoint> trend(Energy energy, List<FuelRecord> records) {
        return FuelEfficiency.trend(energy, records, TREND_POINTS).stream()
                .map(point -> new FuelSummaryResponse.TrendPoint(point.fueledAt(), point.efficiency()))
                .toList();
    }

    /** 오름차순의 마지막 = 최근. 없으면 null */
    private static String latestId(List<FuelRecord> records) {
        return records.isEmpty() ? null : records.get(records.size() - 1).getPublicId();
    }

    /** 기준점이 여럿이면 최근 것 우선 */
    private static String resetPointId(List<FuelRecord> records) {
        for (int i = records.size() - 1; i >= 0; i--) {
            if (records.get(i).isResetPoint()) {
                return records.get(i).getPublicId();
            }
        }
        return null;
    }

    /**
     * 에너지에 맞는 양. 주유는 liters, 충전은 kwh. 반대 칸을 보내면 400
     * 말없이 버리면 화면이 보낸 값이 사라진 줄 모름
     */
    private static BigDecimal amountOf(Energy energy, BigDecimal liters, BigDecimal kwh) {
        if (energy == Energy.ELECTRIC) {
            if (liters != null) {
                throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED,
                        "충전 기록에는 주유량을 적지 않습니다.", "liters");
            }
            return kwh;
        }
        if (kwh != null) {
            throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED,
                    "주유 기록에는 충전량을 적지 않습니다.", "kwh");
        }
        return liters;
    }

    /** null 이면 유지. 충전 기록에는 유종이 없음 */
    private static void changeFuelType(FuelRecord record, FuelType fuelType) {
        if (fuelType == null) {
            return;
        }
        if (record.getEnergy() == Energy.ELECTRIC) {
            throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED,
                    "충전 기록에는 유종을 적지 않습니다.", "fuelType");
        }
        record.changeFuelType(fuelType);
    }

    /** 이력 전체를 한 번 읽어 행 계산 기준을 만듦. 목록·등록·수정 공통. 에너지마다 따로 순회해 합침 */
    private Rows rowsOf(Long vehicleId) {
        List<FuelRecord> all = fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(vehicleId);

        Map<Energy, FuelAnomaly.Baseline> baselines = new EnumMap<>(Energy.class);
        Map<Long, FuelSegment> segments = new HashMap<>();
        Map<Long, FuelSegment.LitersUse> uses = new HashMap<>();
        Map<Long, FuelSegment.Gap> gaps = new HashMap<>();
        Set<Long> beforeResetPoint = new HashSet<>();

        for (Energy energy : Energy.values()) {
            List<FuelRecord> mine = FuelSegment.only(energy, all);
            if (mine.isEmpty()) {
                continue;
            }
            baselines.put(energy, FuelAnomaly.baselineOf(energy, mine));
            segments.putAll(FuelSegment.byClosingRecord(mine));
            uses.putAll(FuelSegment.litersUses(mine));
            gaps.putAll(FuelSegment.gaps(mine));

            // 최근 기준점보다 앞선 기록. 평균 밖이라 "기록 빠짐?(평균에서 뺐다)" 을 붙이지 않음
            for (int i = mine.size() - 1; i >= 0; i--) {
                if (mine.get(i).isResetPoint()) {
                    for (int j = 0; j < i; j++) {
                        beforeResetPoint.add(mine.get(j).getId());
                    }
                    break;
                }
            }
        }

        return new Rows(baselines, segments, uses, gaps, beforeResetPoint);
    }

    /**
     * 행 계산의 이력 전체 기준. 평소 구간·기록마다 닫는 연비 구간·연비가 빠진 이유·기준점 앞 기록
     * 페이지만 보고 정하면 덜 채운 주유·나눠 넣은 주유가 쪽 경계에 걸릴 때 행마다 판정이 달라짐
     */
    private record Rows(Map<Energy, FuelAnomaly.Baseline> baselines, Map<Long, FuelSegment> segments,
                        Map<Long, FuelSegment.LitersUse> litersUses, Map<Long, FuelSegment.Gap> gaps,
                        Set<Long> beforeResetPoint) {

        FuelRecordResponse of(FuelRecord record, FuelRecord previous) {
            // 기준점 앞은 누락 판정 안 함. "확인 필요"(불가능한 값)는 입력 오류라 그대로
            FuelAnomaly.Baseline rowBaseline = beforeResetPoint.contains(record.getId())
                    ? FuelAnomaly.Baseline.NONE
                    : baselines.getOrDefault(record.getEnergy(), FuelAnomaly.Baseline.NONE);
            return FuelRecordResponse.of(record, previous, segments.get(record.getId()),
                    litersUses.getOrDefault(record.getId(), FuelSegment.LitersUse.NONE), gaps.get(record.getId()), rowBaseline);
        }
    }

    private FuelRecord findPrevious(Long vehicleId, FuelRecord record) {
        return fuelRecordRepository
                .findPrevious(vehicleId, record.getEnergy(), record.getOdometer(), record.getId())
                .orElse(null);
    }

    private FuelRecord findRecordInVehicle(Long requesterId, String vehicleId, String recordId) {
        Long id = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId).getId();

        return fuelRecordRepository.findByPublicIdAndVehicleId(recordId, id)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.FUEL_RECORD_NOT_FOUND, "존재하지 않는 주유 기록입니다: " + recordId));
    }
}
