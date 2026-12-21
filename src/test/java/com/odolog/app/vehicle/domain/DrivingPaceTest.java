package com.odolog.app.vehicle.domain;

import com.odolog.app.vehicle.domain.DrivingPace.Reading;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class DrivingPaceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 10, 1);

    @Test
    @DisplayName("가장 이른 점과 가장 늦은 점으로 하루 평균을 낸다")
    void fromFirstAndLast() {
        DrivingPace pace = DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(30), 11000),
                new Reading(TODAY.minusDays(100), 10000),
                new Reading(TODAY, 13000)), TODAY).orElseThrow();

        // 3,000km ÷ 100일 = 하루 30km
        assertThat(pace.dateAfter(300, TODAY)).isEqualTo(TODAY.plusDays(10));
    }

    @Test
    @DisplayName("딱 나누어떨어지는 거리는 그날, 남으면 다음 날로 올린다")
    void roundsUp() {
        DrivingPace pace = new DrivingPace(3000, 100);

        assertThat(pace.dateAfter(30, TODAY)).isEqualTo(TODAY.plusDays(1));
        assertThat(pace.dateAfter(31, TODAY)).isEqualTo(TODAY.plusDays(2));
    }

    @Test
    @DisplayName("두 점이 30일보다 가까우면 말하지 않는다")
    void needsThirtyDays() {
        assertThat(DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(29), 10000),
                new Reading(TODAY, 11000)), TODAY)).isEmpty();
        assertThat(DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(30), 10000),
                new Reading(TODAY, 11000)), TODAY)).isPresent();
    }

    @Test
    @DisplayName("한 점뿐이거나 기록이 없으면 말하지 않는다")
    void needsTwoReadings() {
        assertThat(DrivingPace.of(List.of(), TODAY)).isEmpty();
        assertThat(DrivingPace.of(List.of(new Reading(TODAY.minusDays(60), 10000)), TODAY)).isEmpty();
    }

    @Test
    @DisplayName("1년보다 오래된 기록은 쓰지 않는다")
    void ignoresOldReadings() {
        // 오래전 점까지 쓰면 2년 동안 2,000km 라 하루 3km 남짓
        assertThat(DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(700), 10000),
                new Reading(TODAY.minusDays(10), 12000)), TODAY)).isEmpty();
    }

    @Test
    @DisplayName("주행거리가 줄었거나 그대로면 말하지 않는다")
    void needsDistance() {
        assertThat(DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(60), 12000),
                new Reading(TODAY, 12000)), TODAY)).isEmpty();
        assertThat(DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(60), 12000),
                new Reading(TODAY, 11000)), TODAY)).isEmpty();
    }

    @Test
    @DisplayName("10년보다 먼 예상과 이미 닿은 거리는 말하지 않는다")
    void boundsOfEstimate() {
        // 하루 1km
        DrivingPace slow = new DrivingPace(100, 100);

        assertThat(slow.dateAfter(3650, TODAY)).isEqualTo(TODAY.plusDays(3650));
        assertThat(slow.dateAfter(3651, TODAY)).isNull();
        assertThat(slow.dateAfter(0, TODAY)).isNull();
    }

    @Test
    @DisplayName("오늘 뒤 날짜의 기록은 쓰지 않는다(시간대를 서쪽으로 바꾼 뒤의 '내일' 기록)")
    void ignoresFutureReadings() {
        DrivingPace pace = DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(100), 10000),
                new Reading(TODAY, 13000),
                new Reading(TODAY.plusDays(1), 99000)), TODAY).orElseThrow();

        assertThat(pace).isEqualTo(new DrivingPace(3000, 100));
    }

    @Test
    @DisplayName("같은 날 여러 기록이면 첫날은 가장 작은 값, 끝날은 가장 큰 값을 쓴다")
    void sameDayUsesOuterValues() {
        DrivingPace pace = DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(100), 10500),
                new Reading(TODAY.minusDays(100), 10000),
                new Reading(TODAY.minusDays(100), 10200),
                new Reading(TODAY, 12800),
                new Reading(TODAY, 13000),
                new Reading(TODAY, 12900)), TODAY).orElseThrow();

        assertThat(pace).isEqualTo(new DrivingPace(3000, 100));
    }

    @Test
    @DisplayName("1년 경계의 기록은 쓴다")
    void includesWindowEdge() {
        assertThat(DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(365), 10000),
                new Reading(TODAY, 13650)), TODAY)).contains(new DrivingPace(3650, 365));
        assertThat(DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(366), 10000),
                new Reading(TODAY.minusDays(10), 13650)), TODAY)).isEmpty();
    }

    @Test
    @DisplayName("아주 먼 거리도 int 를 넘치지 않고 계산한다")
    void noOverflow() {
        DrivingPace pace = new DrivingPace(1, 3650);

        assertThat(pace.dateAfter(1, TODAY)).isEqualTo(TODAY.plusDays(3650));
        assertThat(pace.dateAfter(Integer.MAX_VALUE, TODAY)).isNull();
    }

    @Test
    @DisplayName("출발점은 날짜가 가장 이른 점 — 뒤에 더 작은 값이 있어도 날짜가 먼저")
    void firstIsEarliestDateNotSmallestOdometer() {
        DrivingPace pace = DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(100), 10000),
                new Reading(TODAY.minusDays(60), 9000),
                new Reading(TODAY, 15000)), TODAY).orElseThrow();

        // 5,000km ÷ 100일 = 하루 50km
        assertThat(pace.dateAfter(500, TODAY)).isEqualTo(TODAY.plusDays(10));
    }

    @Test
    @DisplayName("끝점은 날짜가 가장 늦은 점 — 앞에 더 큰 값이 있어도 날짜가 먼저")
    void lastIsLatestDateNotLargestOdometer() {
        DrivingPace pace = DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(100), 10000),
                new Reading(TODAY.minusDays(40), 20000),
                new Reading(TODAY, 15000)), TODAY).orElseThrow();

        assertThat(pace.dateAfter(500, TODAY)).isEqualTo(TODAY.plusDays(10));
    }

    @Test
    @DisplayName("끝점은 받은 순서와 무관하게 가장 늦은 날 — 더 큰 값이 뒤에 와도")
    void lastIgnoresLargerOdometerArrivingLater() {
        DrivingPace pace = DrivingPace.of(List.of(
                new Reading(TODAY.minusDays(100), 10000),
                new Reading(TODAY, 15000),
                new Reading(TODAY.minusDays(40), 20000)), TODAY).orElseThrow();

        assertThat(pace.dateAfter(500, TODAY)).isEqualTo(TODAY.plusDays(10));
    }
}
