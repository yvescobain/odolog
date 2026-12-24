package com.odolog.app.summary.dto.response;

import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.response.NextServiceResponse;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.MonthlyCost;
import com.odolog.app.vehicle.domain.AnnualDistance;
import com.odolog.app.vehicle.domain.Vehicle;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** 차 한 대의 한 해. 금액은 통화의 최소 단위, 거리는 km */
public record AnnualReportResponse(
        VehicleInfo vehicle,
        int year,
        /** 고를 수 있는 해. 기록이 있는 해·올해·지금 보는 해, 최근 순 */
        List<Integer> years,
        /** 다음 정비를 판정한 날. 지난 해의 리포트도 오늘 기준 */
        LocalDate today,
        /** 차 주인의 통화. 합계는 이 통화만 */
        String currency,
        /** 그해의 정비·주유·지출 건수. 통화 무관 */
        int recordCount,
        /** 통화가 달라 금액 합계에서 뺀 건수 */
        int otherCurrencyCount,
        long totalCost,
        long fuelCost,
        long maintenanceCost,
        long expenseCost,
        /** 1월부터 12칸. 빈 달은 0 */
        List<MonthlyCost> monthly,
        /** 잴 수 없으면 null */
        Distance distance,
        /** 그해의 정비. 날짜 오름차순 */
        List<ServiceLine> services,
        /** 다음에 할 정비. 차량 상세와 같은 값, 시점이 없는 종류는 제외 */
        List<NextServiceResponse> nextServices
) {

    /** 종이 머리에 적을 것 */
    public record VehicleInfo(
            String id,
            String plateNumber,
            String manufacturer,
            String modelName,
            /** 주유·충전 중 어느 말을 쓸지 */
            String powertrain
    ) {

        public static VehicleInfo from(Vehicle vehicle) {
            return new VehicleInfo(vehicle.getPublicId(), vehicle.getPlateNumber(),
                    vehicle.getManufacturer(), vehicle.getModelName(), vehicle.getPowertrain().name());
        }
    }

    public record Distance(
            int km,
            /** 어느 기록에서 어느 기록까지 쟀는지. from 은 전년도일 수 있음 */
            LocalDate from,
            LocalDate to,
            /** 1km 에 든 비용(소수 2자리). 안 달렸거나 금액을 적은 기록이 없으면 null */
            BigDecimal costPerKm
    ) {

        public static Distance from(AnnualDistance distance, BigDecimal costPerKm) {
            return new Distance(distance.km(), distance.from(), distance.to(), costPerKm);
        }
    }

    public record ServiceLine(
            String id,
            LocalDate date,
            ServiceType type,
            /** 만든 종류의 이름. 없으면 null */
            String customTypeName,
            /** 모르면 null */
            Integer odometer,
            /** 모르면 null. 0 은 무료 */
            Integer cost,
            /** 이 기록의 통화. 합계의 통화와 다를 수 있음 */
            String currency
    ) {

        public static ServiceLine from(MaintenanceRecord record) {
            return new ServiceLine(record.getPublicId(), record.getServiceDate(), record.getType(),
                    record.getCustomType() == null ? null : record.getCustomType().getName(),
                    record.getServiceOdometer(), record.getCost(), record.getCurrency());
        }
    }
}
