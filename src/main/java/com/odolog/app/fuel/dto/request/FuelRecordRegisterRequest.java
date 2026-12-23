package com.odolog.app.fuel.dto.request;

import com.odolog.app.common.validation.InputLimits;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.vehicle.domain.FuelType;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 숫자는 래퍼 타입. int 면 누락 시 0 이 채워져 검증 통과
 * liters 는 @Positive. 0L 이면 0 으로 나누기
 * liters·totalCost 는 선택 입력(@NotNull 없음). 나머지 제약은 null 통과
 */
public record FuelRecordRegisterRequest(

        @NotNull
        LocalDate fueledAt,

        @NotNull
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

        @Size(max = 255)
        String memo,
        /** 가득 채웠는지(충전은 완충). 안 보내면 가득(지금까지의 기록과 같은 뜻) */
        Boolean fullTank,

        /** 주유·충전. 안 보내면 차량 동력의 기본(전기차는 충전) */
        Energy energy,

        /** 충전량(kWh). 충전 기록만, 주유 기록이면 liters */
        @Positive
        @Digits(integer = 4, fraction = 2)
        @DecimalMax(InputLimits.MAX_KWH)
        BigDecimal kwh,

        /** 넣은 유종. 안 보내면 모름(차량의 유종으로 채우지 않음). 충전이면 400 */
        FuelType fuelType
) {

    /** 유종 칸이 생기기 전의 생성자 */
    public FuelRecordRegisterRequest(LocalDate fueledAt, Integer odometer, BigDecimal liters, Integer totalCost,
                                     String memo, Boolean fullTank, Energy energy, BigDecimal kwh) {
        this(fueledAt, odometer, liters, totalCost, memo, fullTank, energy, kwh, null);
    }

    /** 에너지 칸이 생기기 전의 생성자 */
    public FuelRecordRegisterRequest(LocalDate fueledAt, Integer odometer, BigDecimal liters, Integer totalCost,
                                     String memo, Boolean fullTank) {
        this(fueledAt, odometer, liters, totalCost, memo, fullTank, null, null, null);
    }

    /** 가득 채움으로 */
    public FuelRecordRegisterRequest(LocalDate fueledAt, Integer odometer, BigDecimal liters, Integer totalCost,
                                     String memo) {
        this(fueledAt, odometer, liters, totalCost, memo, null, null, null, null);
    }
}
