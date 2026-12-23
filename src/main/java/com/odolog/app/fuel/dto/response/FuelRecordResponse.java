package com.odolog.app.fuel.dto.response;

import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.fuel.domain.FuelAnomaly;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.fuel.domain.FuelSegment;
import com.odolog.app.vehicle.domain.FuelType;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;

/**
 * 저장값 + 계산값. 계산값은 조회 시 산출(직전 기록 변경에 자동 반영)
 * distance null: 첫 기록·기준점·직전과 같은 주행거리. 구간이 안 닫혀도 직전과의 거리는 채움
 * efficiency null: 구간 미성립(덜 채움·주유량 모름 등, 이유는 gap)
 */
public record FuelRecordResponse(
        /** 공개 id(12자) */
        String id,
        /** 주유·충전. 옛 앱은 모르는 칸이라 무시 */
        Energy energy,
        /** 넣은 유종. 모르거나 충전이면 null */
        FuelType fuelType,
        LocalDate fueledAt,
        int odometer,
        /** 주유량(L). 충전 기록은 null */
        BigDecimal liters,
        /** 충전량(kWh). 주유 기록은 null */
        BigDecimal kwh,
        Integer totalCost,
        String currency,
        String memo,
        /** 연비 재계산 기준점 여부 */
        boolean resetPoint,
        /** 가득 채웠는지. 덜 채웠으면 다음 가득 주유의 구간에 합쳐 계산 */
        boolean fullTank,
        /** 이 주유량이 들어간 구간. 덜 채움·같은 주행거리 행의 안내가 계산과 같게 */
        FuelSegment.LitersUse litersUse,

        /** 단위당 단가(통화의 최소 단위). 총액 ÷ 양(주유 L, 충전 kWh) 반올림. 둘 중 하나라도 없으면 null */
        Long pricePerLiter,
        /** 연비 구간의 거리(km). 구간이 없으면 직전 주유 이후 거리, 직전 없으면 null */
        Integer distance,
        /** 효율(주유 km/L, 충전 km/kWh), 소수 2자리. 구간 미성립이면 null */
        BigDecimal efficiency,
        /** 가득 주유인데 연비가 없는 이유. 연비가 있거나 구간을 닫지 않는 기록이면 null */
        FuelSegment.Gap efficiencyGap,
        /** 물리적으로 불가능한 효율(범위는 에너지마다, Energy) = 입력 오류 */
        boolean efficiencySuspicious,

        /** 주유 기록 누락 의심 구간. 평균에서도 제외된 구간 */
        boolean missingRecordSuspected,

        /** 주행거리는 더 큰데 날짜가 직전 기록보다 이름. 둘 중 하나가 잘못 적힌 것 */
        boolean dateBeforePrevious
) {

    /**
     * @param segment 이 기록이 닫는 연비 구간(FuelSegment). 평균과 같은 계산. 없으면 연비 없음
     * @param litersUse 이 기록의 주유량이 들어간 구간. 같은 순회의 결과
     * @param gap 연비가 빠진 이유. 같은 순회의 결과
     */
    public static FuelRecordResponse of(FuelRecord record, FuelRecord previous, FuelSegment segment,
                                          FuelSegment.LitersUse litersUse, FuelSegment.Gap gap,
                                          FuelAnomaly.Baseline baseline) {
        Integer distance = null;
        BigDecimal efficiency = null;

        if (segment != null) {
            // 덜 채운 주유를 지나 왔으면 직전 가득부터의 거리
            distance = segment.distance();
            efficiency = segment.efficiency();
        } else if (!record.isResetPoint() && previous != null
                && record.getOdometer() > previous.getOdometer()) {
            // 연비는 없어도 거리는 표시. 기준점은 직전과 연결 끊김
            distance = record.getOdometer() - previous.getOdometer();
        }

        return new FuelRecordResponse(
                record.getPublicId(),
                record.getEnergy(),
                record.getFuelType(),
                record.getFueledAt(),
                record.getOdometer(),
                record.getLiters(),
                record.getKwh(),
                record.getTotalCost(),
                record.getCurrency(),
                record.getMemo(),
                record.isResetPoint(),
                record.isFullTank(),
                litersUse,
                pricePerLiter(record),
                distance,
                efficiency,
                gap,
                record.getEnergy().isImpossible(efficiency),
                // 불가능한 값 표시 우선. 한 행에 표시 하나
                !record.getEnergy().isImpossible(efficiency)
                        && distance != null
                        && baseline.suspectsMissingRecord(distance, efficiency),
                // 주행거리가 같으면 순서는 넣은 순서일 뿐이라 모순이 아님
                previous != null && previous.getOdometer() < record.getOdometer()
                        && record.getFueledAt().isBefore(previous.getFueledAt())
        );
    }

    /** 총액과 주유량이 모두 있을 때만. long 인 이유: 금액 상한 ÷ 0.01L 이 int 를 넘음 */
    private static Long pricePerLiter(FuelRecord record) {
        BigDecimal amount = record.getAmount();
        if (record.getTotalCost() == null || amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            return null;
        }

        return BigDecimal.valueOf(record.getTotalCost())
                .divide(amount, 0, RoundingMode.HALF_UP)
                .longValue();
    }
}
