package com.odolog.app.vehicle.dto.request;

import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.vehicle.domain.BodyType;
import com.odolog.app.vehicle.domain.FuelType;
import com.odolog.app.vehicle.domain.Powertrain;
import com.odolog.app.vehicle.domain.VehicleColor;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 부분 수정. 보낸 필드만 변경
 * @NotBlank 대신 @Size(min=1) + @Pattern. null(안 보냄) 허용
 * 한 줄 규칙은 등록과 같음. 다르면 등록된 값을 수정에서 못 고침
 * 주행거리는 전용 엔드포인트
 */
public record VehicleUpdateRequest(

        @Size(min = 1, max = 20)
        @Pattern(regexp = ".*\\S.*", message = "공백만으로는 설정할 수 없습니다")
        @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
        String plateNumber,

        @Size(min = 1, max = 50)
        @Pattern(regexp = ".*\\S.*", message = "공백만으로는 설정할 수 없습니다")
        @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
        String manufacturer,

        @Size(min = 1, max = 100)
        @Pattern(regexp = ".*\\S.*", message = "공백만으로는 설정할 수 없습니다")
        @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
        String modelName,

        @Min(1900)
        @Max(2100)
        Integer modelYear,

        VehicleColor color,

        /** 색 지우기(이름 색·직접 고른 색 모두). JSON 은 키 없음과 null 이 같아 따로 둠(규칙 8) */
        Boolean clearColor,

        /** 동력. null 이면 유지. 바꿔도 이미 적은 기록은 그대로 */
        Powertrain powertrain,

        /** 기본 유종. null 이면 유지. 전기차면 400 */
        FuelType fuelType,

        /** 유종 지우기(모름으로) */
        Boolean clearFuelType,

        /** 차 종류. null 이면 유지 */
        BodyType bodyType,

        /** 차 종류 지우기(모델명으로 짐작) */
        Boolean clearBodyType,

        /** 직접 고른 색. null 이면 유지. color 와 함께 오면 이쪽 */
        @Pattern(regexp = InputLimits.CUSTOM_COLOR, message = "#RRGGBB 모양이어야 합니다")
        String customColor
) {

    /** 직접 고른 색 칸이 생기기 전의 생성자 */
    public VehicleUpdateRequest(String plateNumber, String manufacturer, String modelName, Integer modelYear,
                                VehicleColor color, Boolean clearColor, Powertrain powertrain,
                                FuelType fuelType, Boolean clearFuelType, BodyType bodyType, Boolean clearBodyType) {
        this(plateNumber, manufacturer, modelName, modelYear, color, clearColor, powertrain,
                fuelType, clearFuelType, bodyType, clearBodyType, null);
    }

    /** 차 종류 칸이 생기기 전의 생성자 */
    public VehicleUpdateRequest(String plateNumber, String manufacturer, String modelName, Integer modelYear,
                                VehicleColor color, Boolean clearColor, Powertrain powertrain,
                                FuelType fuelType, Boolean clearFuelType) {
        this(plateNumber, manufacturer, modelName, modelYear, color, clearColor, powertrain,
                fuelType, clearFuelType, null, null);
    }

    /** 유종 칸이 생기기 전의 생성자 */
    public VehicleUpdateRequest(String plateNumber, String manufacturer, String modelName, Integer modelYear,
                                VehicleColor color, Boolean clearColor, Powertrain powertrain) {
        this(plateNumber, manufacturer, modelName, modelYear, color, clearColor, powertrain, null, null);
    }

    /** 동력 칸이 생기기 전의 생성자 */
    public VehicleUpdateRequest(String plateNumber, String manufacturer, String modelName, Integer modelYear,
                                VehicleColor color, Boolean clearColor) {
        this(plateNumber, manufacturer, modelName, modelYear, color, clearColor, null, null, null);
    }

    /** 색 칸이 생기기 전의 생성자 */
    public VehicleUpdateRequest(String plateNumber, String manufacturer, String modelName, Integer modelYear) {
        this(plateNumber, manufacturer, modelName, modelYear, null, null, null, null, null);
    }

    public boolean clearsFuelType() {
        return Boolean.TRUE.equals(clearFuelType);
    }

    public boolean clearsBodyType() {
        return Boolean.TRUE.equals(clearBodyType);
    }

    public boolean clearsColor() {
        return Boolean.TRUE.equals(clearColor);
    }
}
