package com.odolog.app.summary.dto.response;

import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.renewal.domain.RenewalKind;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** 홈 화면 한 장에 필요한 값 전부. 요청 1번 */
public record HomeSummaryResponse(
        int vehicleCount,
        long totalOdometer,

        /** 정비 + 주유 + 지출 건수 */
        int recordCount,
        /** 아래 금액들의 통화(사용자 설정). 월별·종류별 금액도 같은 통화만, 건수에는 금액이 빈 기록도 통화 무관하게 셈 */
        String currency,
        /** 통화가 달라 금액 합계에서 뺀 기록 수. 말없이 빼지 않도록 공개 */
        int otherCurrencyRecordCount,
        /** 정비비 + 유류비 + 기타 지출. 구성도 함께 */
        long totalCost,
        long maintenanceCost,
        long fuelCost,
        long expenseCost,

        /** 최근 12개월. 빈 달도 0 으로 채운 12칸 */
        List<MonthlyCost> monthly,
        /** 정비 종류별. 기록 있는 종류만, 비용 내림차순 */
        List<TypeCost> byType,
        /** 지출 종류별. 기록 있는 종류만, 금액 내림차순 */
        List<CategoryCost> byExpenseCategory,
        List<VehicleLine> vehicles,
        /** 정비·주유·지출을 섞은 최근 5건 */
        List<RecentActivity> recent,
        /** 모든 차량의 다음 정비 중 급한 순 5건. 지남 → 곧 → 주기 중 남은 몫이 작은 순 */
        List<UpcomingService> upcoming,
        /** 다음 시점이 있는 정비 전체 수. 5건 밖의 수를 밝히려고 */
        int upcomingTotal,
        /** 모든 차량의 날짜로 돌아오는 일 중 마감 이른 순 5건(지난 것이 자연히 먼저) */
        List<UpcomingRenewal> renewals,
        /** 일정 전체 수 */
        int renewalTotal
) {

    /** 홈의 다가오는 일정 한 줄. 판정·남은 날은 서버의 오늘 기준 */
    public record UpcomingRenewal(
            /** 공개 id */
            String vehicleId,
            String vehicleName,
            /** 일정의 공개 id. 했음·수정은 차량 화면에서 */
            String renewalId,
            RenewalKind kind,
            /** 직접 붙인 이름. 없으면 종류 이름으로 */
            String name,
            LocalDate dueDate,
            Integer repeatMonths,
            boolean overdue,
            boolean dueSoon,
            /** 지났으면 음수 */
            int remainingDays
    ) {
    }

    /** 홈의 다가오는 정비 한 줄. 남은 양은 서버의 오늘·현재 주행거리 기준 */
    public record UpcomingService(
            /** 공개 id */
            String vehicleId,
            String vehicleName,
            ServiceType type,
            boolean overdue,
            boolean dueSoon,
            /** 다음 주행거리까지 남은 km. 지났으면 음수, 주행거리 기준이 없으면 null */
            Integer remainingKm,
            /** 다음 날짜까지 남은 날. 지났으면 음수, 기간 기준이 없으면 null */
            Integer remainingDays,
            Integer nextOdometer,
            LocalDate nextDate,
            /** 주행거리 기준에 닿을 예상 날. 하루 평균으로 계산, 날짜 기준보다 이를 때만. 아니면 null */
            LocalDate estimatedDate,
            /** 예상 날까지 남은 날. estimatedDate 가 없으면 null */
            Integer estimatedDays,
            /** 만든 종류의 이름. 있으면 type 은 OTHER */
            String customTypeName
    ) {
    }

    public record MonthlyCost(
            /** 'YYYY-MM' */
            String month,
            long cost,
            long maintenanceCost,
            long fuelCost,
            long expenseCost,
            /** 사용자 통화 기록 + 금액이 빈 기록(통화 무관) 건수. 금액 합계에는 0 */
            int count
    ) {
    }

    /** 만든 종류는 종류마다 한 줄(type OTHER + 이름) */
    public record TypeCost(
            ServiceType type,
            long cost,
            int count,
            /** 금액을 적은 건수. 0 이면 cost 의 0 은 모름 */
            int pricedCount,
            /** 만든 종류의 이름. 없으면 null */
            String customTypeName
    ) {
    }

    public record CategoryCost(
            ExpenseCategory category,
            long cost,
            int count
    ) {
    }

    public record VehicleLine(
            /** 공개 id. 차량 상세 링크용 */
            String id,
            String plateNumber,
            String manufacturer,
            String modelName,
            /** 차체 색 이름. 홈의 빛. 모르면 null */
            String color,
            int odometer,
            int maintenanceCount,
            /** 정비 이력 없으면 null */
            LocalDate lastServiceDate,
            /** 기준점 뒤에 닫힌 가득 → 가득 구간이 없으면 null(주유 1건·전부 덜 채움·주유량 모름 포함) */
            BigDecimal averageEfficiency,
            /** 권장 주기가 지난 정비 종류 수. 차량 상세와 같은 NextService 계산 */
            int overdueServiceCount,
            /** 곧 해야 할 정비 종류 수(지난 것 제외) */
            int dueSoonServiceCount,
            /** 동력. 화면이 연비·전비 중 무엇을 보일지 */
            String powertrain,
            /** 평균 전비(km/kWh). 충전 구간이 없으면 null */
            BigDecimal averageElectricEfficiency,
            /** 공유받은 차의 주인 닉네임. 내 차면 null */
            String ownerNickname,
            /** 이 차의 다음 정비 전부(시점이 있는 것만). 홈의 주행선 */
            List<RoadService> nextServices
    ) {
    }

    /** 주행선에 설 정비 하나. 남은 양의 뜻은 UpcomingService 와 같음 */
    public record RoadService(
            ServiceType type,
            /** 만든 종류의 이름. 있으면 type 은 OTHER */
            String customTypeName,
            boolean overdue,
            boolean dueSoon,
            Integer remainingKm,
            Integer remainingDays
    ) {
    }

    /** 정비·주유·지출 공용. kind 에 따라 채워지는 필드가 다름 */
    public record RecentActivity(
            /** "MAINTENANCE"·"FUEL"·"EXPENSE" */
            String kind,
            /** 공개 id */
            String recordId,
            LocalDate date,
            /** 공개 id */
            String vehicleId,
            String vehicleName,
            /** 금액을 안 적었으면 null(정비·주유 모두). 한 건 표시라 0 과 구분 */
            Long cost,
            /** 이 기록의 통화. 한 건 표시라 사용자 통화와 달라도 그대로 */
            String currency,
            /** 정비만 */
            ServiceType type,
            /** 주유만 */
            BigDecimal liters,
            /** 지출만 */
            ExpenseCategory category,
            /** 정비 중 만든 종류만. 이름 */
            String customTypeName,
            /** 주유 기록만. "FUEL"·"ELECTRIC" */
            String energy,
            /** 충전만. 충전량(kWh) */
            BigDecimal kwh
    ) {
    }
}
