package com.odolog.app.account.dto.response;

import com.odolog.app.expense.domain.Expense;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceInterval;
import com.odolog.app.renewal.domain.Renewal;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.domain.Vehicle;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

/**
 * 계정 기록 전체. 백업용이라 계산값(연비·단가) 제외
 * 기록은 차량 밑에 중첩. 우리 DB 의 id 없이도 소속 파악 가능
 * 시각은 전부 사용자 시간대 + 오프셋. 오프셋이 없으면 같은 파일 안의 시각끼리도 비교할 수 없음
 */
public record AccountExportResponse(
        OffsetDateTime exportedAt,
        UserData user,
        List<VehicleData> vehicles,
        /** 사용자가 만든 정비 종류. 기록은 이름으로 가리킴 */
        List<ServiceTypeData> customServiceTypes
) {

    public record ServiceTypeData(
            String name,
            Integer intervalKm,
            Integer intervalMonths
    ) {
        static ServiceTypeData from(CustomServiceType type) {
            return new ServiceTypeData(type.getName(), type.getIntervalKm(), type.getIntervalMonths());
        }
    }

    public record UserData(
            String email,
            String nickname,
            OffsetDateTime createdAt
    ) {
        static UserData from(User user, ZoneId zone) {
            // 비밀번호 해시 제외
            return new UserData(user.getEmail(), user.getNickname(), at(user.getCreatedAt(), zone));
        }
    }

    public record VehicleData(
            String plateNumber,
            String manufacturer,
            String modelName,
            Integer modelYear,
            int odometer,
            /** 차체 색. 모르면 null */
            String color,
            /** 직접 고른 색(#RRGGBB). 없으면 null */
            String customColor,
            /** 동력 */
            String powertrain,
            /** 기본 유종. 모르면 null */
            String fuelType,
            /** 직접 고른 차 종류. 안 골랐으면 null */
            String bodyType,
            OffsetDateTime createdAt,
            List<MaintenanceData> maintenanceRecords,
            List<FuelData> fuelRecords,
            List<ExpenseData> expenses,
            /** 차량별 권장 주기. 빠지면 복원한 차가 기본값으로 돌아감 */
            List<IntervalData> serviceIntervals,
            /** 날짜로 돌아오는 일. 지금 마감일 그대로(지남·곧은 계산값이라 뺌) */
            List<RenewalData> renewals
    ) {
    }

    public record RenewalData(
            String kind,
            String name,
            LocalDate dueDate,
            Integer repeatMonths
    ) {
        static RenewalData from(Renewal renewal) {
            return new RenewalData(renewal.getKind().name(), renewal.getName(),
                    renewal.getDueDate(), renewal.getRepeatMonths());
        }
    }

    public record IntervalData(
            String type,
            Integer intervalKm,
            Integer intervalMonths
    ) {
        static IntervalData from(ServiceInterval interval) {
            return new IntervalData(interval.getType().name(),
                    interval.getIntervalKm(), interval.getIntervalMonths());
        }
    }

    public record MaintenanceData(
            String type,
            /** 만든 종류의 이름. 없으면 null */
            String customType,
            String description,
            /** 안 적었으면 null */
            Integer cost,
            /** ISO 4217. 금액은 이 통화의 최소 단위 */
            String currency,
            Integer serviceOdometer,
            LocalDate serviceDate,
            OffsetDateTime createdAt
    ) {
        static MaintenanceData from(MaintenanceRecord record, ZoneId zone) {
            return new MaintenanceData(
                    record.getType().name(),
                    record.getCustomType() == null ? null : record.getCustomType().getName(),
                    record.getDescription(),
                    record.getCost(),
                    record.getCurrency(),
                    record.getServiceOdometer(),
                    record.getServiceDate(),
                    at(record.getCreatedAt(), zone));
        }
    }

    public record FuelData(
            LocalDate fueledAt,
            int odometer,
            BigDecimal liters,
            Integer totalCost,
            String currency,
            String memo,
            boolean resetPoint,
            boolean fullTank,
            /** 주유·충전 */
            String energy,
            /** 충전량(kWh). 주유 기록은 null */
            BigDecimal kwh,
            /** 넣은 유종. 모르거나 충전이면 null */
            String fuelType,
            OffsetDateTime createdAt
    ) {
        static FuelData from(FuelRecord record, ZoneId zone) {
            return new FuelData(
                    record.getFueledAt(),
                    record.getOdometer(),
                    record.getLiters(),
                    record.getTotalCost(),
                    record.getCurrency(),
                    record.getMemo(),
                    record.isResetPoint(),
                    record.isFullTank(),
                    record.getEnergy().name(),
                    record.getKwh(),
                    record.getFuelType() == null ? null : record.getFuelType().name(),
                    at(record.getCreatedAt(), zone));
        }
    }

    public record ExpenseData(
            String category,
            int amount,
            /** ISO 4217. 금액은 이 통화의 최소 단위 */
            String currency,
            LocalDate expenseDate,
            String memo,
            OffsetDateTime createdAt
    ) {
        static ExpenseData from(Expense expense, ZoneId zone) {
            return new ExpenseData(
                    expense.getCategory().name(),
                    expense.getAmount(),
                    expense.getCurrency(),
                    expense.getExpenseDate(),
                    expense.getMemo(),
                    at(expense.getCreatedAt(), zone));
        }
    }

    /** 기록 시각(JVM 시간대로 저장된 로컬 시각) → 사용자 시간대 + 오프셋 */
    private static OffsetDateTime at(LocalDateTime stored, ZoneId zone) {
        return stored == null ? null
                : stored.atZone(ZoneId.systemDefault()).withZoneSameInstant(zone).toOffsetDateTime();
    }

    public static AccountExportResponse of(
            Instant exportedAt,
            User user,
            List<Vehicle> vehicles,
            Map<Long, List<MaintenanceRecord>> maintenanceByVehicle,
            Map<Long, List<FuelRecord>> fuelByVehicle,
            Map<Long, List<Expense>> expensesByVehicle,
            Map<Long, List<ServiceInterval>> intervalsByVehicle,
            Map<Long, List<Renewal>> renewalsByVehicle,
            List<CustomServiceType> customServiceTypes) {

        ZoneId zone = ZoneId.of(user.getTimeZone());
        List<VehicleData> vehicleData = vehicles.stream()
                .map(vehicle -> new VehicleData(
                        vehicle.getPlateNumber(),
                        vehicle.getManufacturer(),
                        vehicle.getModelName(),
                        vehicle.getModelYear(),
                        vehicle.getOdometer(),
                        vehicle.getColor() == null ? null : vehicle.getColor().name(),
                        vehicle.getCustomColor(),
                        vehicle.getPowertrain().name(),
                        vehicle.getFuelType() == null ? null : vehicle.getFuelType().name(),
                        vehicle.getBodyType() == null ? null : vehicle.getBodyType().name(),
                        at(vehicle.getCreatedAt(), zone),
                        maintenanceByVehicle.getOrDefault(vehicle.getId(), List.of()).stream()
                                .map(record -> MaintenanceData.from(record, zone))
                                .toList(),
                        fuelByVehicle.getOrDefault(vehicle.getId(), List.of()).stream()
                                .map(record -> FuelData.from(record, zone))
                                .toList(),
                        expensesByVehicle.getOrDefault(vehicle.getId(), List.of()).stream()
                                .map(expense -> ExpenseData.from(expense, zone))
                                .toList(),
                        intervalsByVehicle.getOrDefault(vehicle.getId(), List.of()).stream()
                                .map(IntervalData::from)
                                .toList(),
                        renewalsByVehicle.getOrDefault(vehicle.getId(), List.of()).stream()
                                .map(RenewalData::from)
                                .toList()))
                .toList();

        return new AccountExportResponse(exportedAt.atZone(zone).toOffsetDateTime(),
                UserData.from(user, zone), vehicleData,
                customServiceTypes.stream().map(ServiceTypeData::from).toList());
    }
}
