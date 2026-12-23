package com.odolog.app.fuel.dto.request;

import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.vehicle.domain.FuelType;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 부분 수정. 보낸 필드만 변경
 * liters·totalCost 는 유지·변경·비움 세 상태라 clear 플래그 별도
 * JSON 의 키 없음과 null 이 같게 도착해서 null 로는 비움 표현 불가. Optional 도 같은 문제
 */
public record FuelRecordUpdateRequest(
        LocalDate fueledAt,

        @PositiveOrZero
        @Max(InputLimits.MAX_ODOMETER)
        Integer odometer,

        @Positive
        @Digits(integer = 4, fraction = 2)
        @DecimalMax(InputLimits.MAX_LITERS)
        BigDecimal liters,

        @PositiveOrZero
        @Max(InputLimits.MAX_AMOUNT)
        Integer totalCost,

        /** 주유량 비움. 값과 함께 오면 비움 우선 */
        Boolean clearLiters,

        /** 결제 금액 비움 */
        Boolean clearTotalCost,

        @Size(max = 255)
        String memo,

        /** 연비 기준점 표시/해제. null 이면 유지 */
        Boolean resetPoint,
        /** 가득 채웠는지. null 이면 유지 */
        Boolean fullTank,

        /** 충전량(kWh). 충전 기록만. 에너지는 바꿀 수 없음 */
        @Positive
        @Digits(integer = 4, fraction = 2)
        @DecimalMax(InputLimits.MAX_KWH)
        BigDecimal kwh,

        /** 충전량 비움 */
        Boolean clearKwh,

        /** 유종. null 이면 유지. 충전 기록이면 400 */
        FuelType fuelType,

        /** 유종 비움(모름으로) */
        Boolean clearFuelType
) {

    /** 유종 칸이 생기기 전의 생성자 */
    public FuelRecordUpdateRequest(LocalDate fueledAt, Integer odometer, BigDecimal liters, Integer totalCost,
                                   Boolean clearLiters, Boolean clearTotalCost, String memo, Boolean resetPoint,
                                   Boolean fullTank, BigDecimal kwh, Boolean clearKwh) {
        this(fueledAt, odometer, liters, totalCost, clearLiters, clearTotalCost, memo, resetPoint, fullTank,
                kwh, clearKwh, null, null);
    }

    /** 충전량 칸이 생기기 전의 생성자 */
    public FuelRecordUpdateRequest(LocalDate fueledAt, Integer odometer, BigDecimal liters, Integer totalCost,
                                   Boolean clearLiters, Boolean clearTotalCost, String memo, Boolean resetPoint,
                                   Boolean fullTank) {
        this(fueledAt, odometer, liters, totalCost, clearLiters, clearTotalCost, memo, resetPoint, fullTank,
                null, null, null, null);
    }

    /** 가득 여부는 그대로 */
    public FuelRecordUpdateRequest(LocalDate fueledAt, Integer odometer, BigDecimal liters, Integer totalCost,
                                   Boolean clearLiters, Boolean clearTotalCost, String memo, Boolean resetPoint) {
        this(fueledAt, odometer, liters, totalCost, clearLiters, clearTotalCost, memo, resetPoint, null,
                null, null, null, null);
    }
}
