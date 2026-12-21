package com.odolog.app.maintenance.dto.response;

import com.odolog.app.maintenance.domain.NextService;
import com.odolog.app.maintenance.domain.ServiceType;

import java.time.LocalDate;

/**
 * 종류 하나의 다음 정비 시점
 *
 * @param overdue 주행거리·날짜 중 하나라도 지남. 화면 간 판정 일치를 위해 서버 판정
 */
public record NextServiceResponse(
        ServiceType type,
        Integer lastServiceOdometer,
        Integer nextServiceOdometer,
        LocalDate lastServiceDate,
        LocalDate nextServiceDate,
        boolean overdue,
        /** 아직 안 지났지만 곧(1,000km 또는 1개월 안, 주기의 마지막 1/5 까지). 판정은 서버 */
        boolean dueSoon,
        /** 실제 적용 주기. 차량별 설정 우선 */
        Integer intervalKm,
        Integer intervalMonths,
        /** 기본값 덮어씀 여부 */
        boolean customized,
        /** 직접 정한 km 주기. 기본값이면 null. 편집 폼이 기본값을 설정으로 굳히지 않게 */
        Integer customIntervalKm,
        /** 직접 정한 개월 주기. 기본값이면 null */
        Integer customIntervalMonths,
        /** 종류의 기본 주기. 편집 폼에서 칸을 비우면 쓰일 값이라 그대로 보여 줌 */
        Integer defaultIntervalKm,
        Integer defaultIntervalMonths,
        /** 주행거리 기준에 닿을 예상 날. 기록이 30일 넘게 쌓였고 날짜 기준보다 이를 때만, 아니면 null */
        LocalDate estimatedServiceDate,
        /** 만든 종류. 있으면 type 은 OTHER, 주기 조정은 종류 자체에서(차량별 아님) */
        String customTypeId,
        String customTypeName,
        /** 다음 주행거리까지 남은 km. 지났으면 음수, 기준이 없으면 null. 홈의 다가오는 정비와 같은 값 */
        Integer remainingKm,
        /** 다음 날짜까지 남은 날(사용자의 오늘 기준). 지났으면 음수, 기준이 없으면 null */
        Integer remainingDays
) {

    public static NextServiceResponse from(NextService next, int currentOdometer, LocalDate today) {
        return new NextServiceResponse(
                next.type(),
                next.lastOdometer(),
                next.nextOdometer(),
                next.lastDate(),
                next.nextDate(),
                next.overdue(),
                next.dueSoon(),
                next.intervalKm(),
                next.intervalMonths(),
                next.customized(),
                next.customIntervalKm(),
                next.customIntervalMonths(),
                next.defaultIntervalKm(),
                next.defaultIntervalMonths(),
                next.estimatedDate(),
                next.customType() == null ? null : next.customType().getPublicId(),
                next.customType() == null ? null : next.customType().getName(),
                next.remainingKm(currentOdometer),
                next.remainingDays(today));
    }
}
