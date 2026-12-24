package com.odolog.app.vehicle.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/**
 * 한 해 동안 달린 거리. 기록(정비·주유)의 날짜·주행거리로 계산
 * 전년도 마지막 기록에서 출발. 그해 첫 기록에서 재면 연초에 달린 거리가 어느 해에도 안 들어감
 *
 * @param km   달린 거리. 0 이면 두 기록 사이에 안 탄 것
 * @param from 출발 기록의 날짜. 화면이 어디부터 쟀는지 밝힘
 * @param to   그해 마지막 기록의 날짜
 */
public record AnnualDistance(int km, LocalDate from, LocalDate to) {

    /** 날짜 순, 같은 날이면 주행거리 순 */
    private static final Comparator<DrivingPace.Reading> IN_ORDER =
            Comparator.comparing(DrivingPace.Reading::date).thenComparingInt(DrivingPace.Reading::odometer);

    /** 그해 기록이 없음·잴 두 점이 없음·주행거리가 줄었음(계기판 교체·정정)이면 없음 */
    public static Optional<AnnualDistance> of(List<DrivingPace.Reading> readings, int year) {
        List<DrivingPace.Reading> inYear = readings.stream()
                .filter(reading -> reading.date().getYear() == year)
                .sorted(IN_ORDER)
                .toList();
        if (inYear.isEmpty()) {
            return Optional.empty();
        }

        DrivingPace.Reading start = readings.stream()
                .filter(reading -> reading.date().getYear() < year)
                .max(IN_ORDER)
                .orElse(inYear.get(0));
        DrivingPace.Reading end = inYear.get(inYear.size() - 1);

        int km = end.odometer() - start.odometer();
        // 같은 날 같은 값이면 한 점. 0km 를 달린 것이 아니라 모르는 것
        if (km < 0 || start.equals(end)) {
            return Optional.empty();
        }

        return Optional.of(new AnnualDistance(km, start.date(), end.date()));
    }

    /** 1km 에 든 비용(통화의 최소 단위, 소수 2자리). 안 달렸으면 나눌 수 없어 null */
    public BigDecimal costPerKm(long cost) {
        return km == 0 ? null
                : BigDecimal.valueOf(cost).divide(BigDecimal.valueOf(km), 2, RoundingMode.HALF_UP);
    }
}
