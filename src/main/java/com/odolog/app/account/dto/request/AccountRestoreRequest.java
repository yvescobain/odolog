package com.odolog.app.account.dto.request;

import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.vehicle.domain.BodyType;
import com.odolog.app.vehicle.domain.FuelType;
import com.odolog.app.vehicle.domain.Powertrain;
import com.odolog.app.vehicle.domain.VehicleColor;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.renewal.domain.RenewalKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * 내보낸 JSON 의 복원 요청
 * 사용자 정보는 받지 않음. 내 계정에 기록만 추가
 * 검증은 등록 DTO 와 동일. 파일 경로로 느슨한 데이터 유입 방지
 */
public record AccountRestoreRequest(

        // 원소 null 은 400. 없으면 서비스에서 NPE 로 500
        // 개수 상한은 서비스(IMPORT_TOO_LARGE). @Size 면 화면이 이유를 말하지 못하는 VALIDATION_FAILED
        @NotNull
        List<@NotNull @Valid VehicleData> vehicles,

        /** 만든 정비 종류. 옛 파일에는 없어 null 허용 */
        @Size(max = InputLimits.MAX_CUSTOM_SERVICE_TYPES) List<@NotNull @Valid ServiceTypeData> customServiceTypes
) {

    /** 만든 정비 종류 칸이 생기기 전의 생성자 */
    public AccountRestoreRequest(List<VehicleData> vehicles) {
        this(vehicles, null);
    }

    /** 옛 파일 대비 빈 목록 반환 */
    public List<ServiceTypeData> customServiceTypes() {
        return customServiceTypes == null ? List.of() : customServiceTypes;
    }

    /** 등록과 같은 검증. 주기 하나 이상은 서비스 */
    public record ServiceTypeData(
            @NotBlank @Size(max = InputLimits.MAX_SERVICE_TYPE_NAME)
            @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
            String name,
            @Positive @Max(InputLimits.MAX_INTERVAL_KM) Integer intervalKm,
            @Positive @Max(InputLimits.MAX_INTERVAL_MONTHS) Integer intervalMonths
    ) {
    }

    public record VehicleData(
            // 등록과 같은 한 줄 규칙. 파일로 들어온 줄바꿈·방향 뒤집기 문자 차단
            @NotBlank @Size(max = 20)
            @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
            String plateNumber,
            @NotBlank @Size(max = 50)
            @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
            String manufacturer,
            @NotBlank @Size(max = 100)
            @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
            String modelName,
            // 내보내기·DB 는 연식 없음(null)을 허용. 필수로 받으면 자기 백업을 못 넣음
            @Min(1900) @Max(2100) Integer modelYear,
            // int 면 빠진 값이 조용히 0. 등록과 같이 필수
            @NotNull @PositiveOrZero @Max(InputLimits.MAX_ODOMETER) Integer odometer,

            @NotNull List<@NotNull @Valid MaintenanceData> maintenanceRecords,
            @NotNull List<@NotNull @Valid FuelData> fuelRecords,

            /** 지출. 옛 파일에는 없을 수 있어 null 허용 */
            List<@NotNull @Valid ExpenseData> expenses,

            /** 차량별 권장 주기. 옛 파일에는 없을 수 있어 null 허용 */
            @Size(max = 30) List<@NotNull @Valid IntervalData> serviceIntervals,

            /** 차체 색. 옛 파일에는 없어 null 허용 */
            VehicleColor color,

            /** 날짜로 돌아오는 일. 옛 파일에는 없어 null 허용 */
            List<@NotNull @Valid RenewalData> renewals,

            /** 동력. 옛 파일에는 없어 null 이면 연료 */
            Powertrain powertrain,

            /** 기본 유종. 옛 파일에는 없어 null 이면 모름 */
            FuelType fuelType,

            /** 직접 고른 차 종류. 옛 파일에는 없어 null 허용 */
            BodyType bodyType,

            /** 직접 고른 색. 옛 파일에는 없어 null 허용 */
            @Pattern(regexp = InputLimits.CUSTOM_COLOR, message = "#RRGGBB 모양이어야 합니다")
            String customColor
    ) {

        /** 유종 칸이 생기기 전의 생성자 */
        public VehicleData(String plateNumber, String manufacturer, String modelName, Integer modelYear,
                           Integer odometer, List<MaintenanceData> maintenanceRecords, List<FuelData> fuelRecords,
                           List<ExpenseData> expenses, List<IntervalData> serviceIntervals, VehicleColor color,
                           List<RenewalData> renewals, Powertrain powertrain) {
            this(plateNumber, manufacturer, modelName, modelYear, odometer, maintenanceRecords, fuelRecords,
                    expenses, serviceIntervals, color, renewals, powertrain, null, null, null);
        }

        /** 지출 칸이 생기기 전의 모양. 테스트가 씀 */
        public VehicleData(String plateNumber, String manufacturer, String modelName, Integer modelYear,
                           Integer odometer, List<MaintenanceData> maintenanceRecords,
                           List<FuelData> fuelRecords, List<IntervalData> serviceIntervals) {
            this(plateNumber, manufacturer, modelName, modelYear, odometer, maintenanceRecords, fuelRecords,
                    null, serviceIntervals, null, null, null, null, null, null);
        }

        /** 옛 파일 대비 빈 목록 반환 */
        public List<RenewalData> renewals() {
            return renewals == null ? List.of() : renewals;
        }

        /** 옛 파일 대비 빈 목록 반환 */
        public List<IntervalData> serviceIntervals() {
            return serviceIntervals == null ? List.of() : serviceIntervals;
        }

        /** 옛 파일 대비 빈 목록 반환 */
        public List<ExpenseData> expenses() {
            return expenses == null ? List.of() : expenses;
        }
    }

    public record IntervalData(
            @NotNull ServiceType type,
            @Positive @Max(InputLimits.MAX_INTERVAL_KM) Integer intervalKm,
            @Positive @Max(InputLimits.MAX_INTERVAL_MONTHS) Integer intervalMonths
    ) {
    }

    public record MaintenanceData(
            @NotNull ServiceType type,
            /** 만든 종류의 이름. 옛 파일에는 없음 */
            @Size(max = InputLimits.MAX_SERVICE_TYPE_NAME)
            @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
            String customType,
            @Size(max = 255) String description,
            @PositiveOrZero @Max(InputLimits.MAX_AMOUNT) Integer cost,
            // 없으면 옛 파일(원화). 목록 검사는 서비스
            @Size(max = 3) String currency,
            @PositiveOrZero @Max(InputLimits.MAX_ODOMETER) Integer serviceOdometer,
            @NotNull LocalDate serviceDate
    ) {

        /** 만든 종류 칸이 생기기 전의 생성자 */
        public MaintenanceData(ServiceType type, String description, Integer cost, String currency,
                               Integer serviceOdometer, LocalDate serviceDate) {
            this(type, null, description, cost, currency, serviceOdometer, serviceDate);
        }
    }

    /** 등록과 같은 검증. 이름 규칙·마감일 범위는 서비스 */
    public record RenewalData(
            @NotNull RenewalKind kind,
            @Size(max = InputLimits.MAX_RENEWAL_NAME)
            @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
            String name,
            @NotNull LocalDate dueDate,
            @Positive @Max(InputLimits.MAX_INTERVAL_MONTHS) Integer repeatMonths
    ) {
    }

    public record ExpenseData(
            @NotNull ExpenseCategory category,
            @NotNull @PositiveOrZero @Max(InputLimits.MAX_AMOUNT) Integer amount,
            @Size(max = 3) String currency,
            @NotNull LocalDate expenseDate,
            @Size(max = 255) String memo
    ) {
    }

    public record FuelData(
            @NotNull LocalDate fueledAt,
            @NotNull @PositiveOrZero @Max(InputLimits.MAX_ODOMETER) Integer odometer,
            @Positive @Digits(integer = 4, fraction = 2) @DecimalMax(InputLimits.MAX_LITERS) BigDecimal liters,
            @PositiveOrZero @Max(InputLimits.MAX_AMOUNT) Integer totalCost,
            @Size(max = 3) String currency,
            @Size(max = 255) String memo,
            boolean resetPoint,
            /** 옛 파일에는 없음. 없으면 가득 */
            Boolean fullTank,
            /** 옛 파일에는 없음. 없으면 주유 */
            Energy energy,
            /** 충전량. 충전 기록만 */
            @Positive @Digits(integer = 4, fraction = 2) @DecimalMax(InputLimits.MAX_KWH) BigDecimal kwh,
            /** 넣은 유종. 옛 파일에는 없어 null 이면 모름 */
            FuelType fuelType
    ) {

        /** 유종 칸이 생기기 전의 생성자 */
        public FuelData(LocalDate fueledAt, Integer odometer, BigDecimal liters, Integer totalCost,
                        String currency, String memo, boolean resetPoint, Boolean fullTank, Energy energy,
                        BigDecimal kwh) {
            this(fueledAt, odometer, liters, totalCost, currency, memo, resetPoint, fullTank, energy, kwh, null);
        }

        public FuelData(LocalDate fueledAt, Integer odometer, BigDecimal liters, Integer totalCost,
                        String currency, String memo, boolean resetPoint) {
            this(fueledAt, odometer, liters, totalCost, currency, memo, resetPoint, null, null, null, null);
        }

        /** 에너지 칸이 생기기 전의 생성자 */
        public FuelData(LocalDate fueledAt, Integer odometer, BigDecimal liters, Integer totalCost,
                        String currency, String memo, boolean resetPoint, Boolean fullTank) {
            this(fueledAt, odometer, liters, totalCost, currency, memo, resetPoint, fullTank, null, null, null);
        }

        /** 없으면 주유 */
        public Energy energyOrFuel() {
            return energy == null ? Energy.FUEL : energy;
        }

        /** 에너지에 맞는 칸의 양 */
        public BigDecimal amount() {
            return energyOrFuel() == Energy.ELECTRIC ? kwh : liters;
        }
    }
}
