package com.odolog.app.vehicle.domain;

import com.odolog.app.vehicle.domain.DrivingPace.Reading;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class AnnualDistanceTest {

    @Test
    @DisplayName("전년도 마지막 기록에서 그해 마지막 기록까지 — 입력 순서와 무관하고 다른 해는 섞이지 않는다")
    void fromLastReadingOfPreviousYear() {
        List<Reading> readings = List.of(
                at("2026-11-30", 22_000), at("2027-01-05", 23_000), at("2025-12-20", 10_000),
                at("2025-03-01", 5_000), at("2026-02-01", 11_500));

        assertThat(AnnualDistance.of(readings, 2026)).contains(
                new AnnualDistance(12_000, LocalDate.of(2025, 12, 20), LocalDate.of(2026, 11, 30)));
    }

    @Test
    @DisplayName("이어지는 두 해를 더하면 전체 거리 — 해가 바뀌는 사이의 거리가 빠지거나 두 번 들어가지 않는다")
    void yearsAddUp() {
        List<Reading> readings = List.of(
                at("2025-01-10", 1_000), at("2025-12-01", 9_000), at("2026-02-01", 11_000), at("2026-12-01", 20_000));

        int sum = AnnualDistance.of(readings, 2025).orElseThrow().km()
                + AnnualDistance.of(readings, 2026).orElseThrow().km();

        assertThat(sum).isEqualTo(19_000);
    }

    @Test
    @DisplayName("전년도 기록이 없으면 그해 첫 기록부터 잰다")
    void firstYear() {
        assertThat(AnnualDistance.of(List.of(at("2026-05-01", 300), at("2026-09-01", 4_300)), 2026)).contains(
                new AnnualDistance(4_000, LocalDate.of(2026, 5, 1), LocalDate.of(2026, 9, 1)));
    }

    @Test
    @DisplayName("같은 날 기록이 둘이면 작은 값에서 큰 값까지")
    void sameDay() {
        assertThat(AnnualDistance.of(List.of(at("2026-05-01", 700), at("2026-05-01", 300)), 2026))
                .get().extracting(AnnualDistance::km).isEqualTo(400);
    }

    @Test
    @DisplayName("그해 기록이 없거나 잴 두 점이 없으면 없음 — 0km 로 보이지 않게")
    void unknown() {
        assertThat(AnnualDistance.of(List.of(), 2026)).isEmpty();
        assertThat(AnnualDistance.of(List.of(at("2025-05-01", 300), at("2027-05-01", 900)), 2026)).isEmpty();
        assertThat(AnnualDistance.of(List.of(at("2026-05-01", 300)), 2026)).isEmpty();
        assertThat(AnnualDistance.of(List.of(at("2026-05-01", 300), at("2026-05-01", 300)), 2026)).isEmpty();
    }

    @Test
    @DisplayName("주행거리가 줄었으면 없음 — 계기판 교체·정정")
    void decreased() {
        assertThat(AnnualDistance.of(List.of(at("2025-12-01", 90_000), at("2026-06-01", 1_000)), 2026)).isEmpty();
    }

    @Test
    @DisplayName("날짜가 다른데 값이 같으면 0km — 안 탄 것이고, km당 비용은 낼 수 없다")
    void parked() {
        AnnualDistance parked = AnnualDistance.of(
                List.of(at("2025-12-01", 5_000), at("2026-06-01", 5_000)), 2026).orElseThrow();

        assertThat(parked.km()).isZero();
        assertThat(parked.costPerKm(10_000)).isNull();
    }

    @Test
    @DisplayName("km당 비용은 소수 둘째 자리에서 반올림")
    void costPerKm() {
        AnnualDistance distance = new AnnualDistance(3, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 2, 1));

        assertThat(distance.costPerKm(200)).isEqualByComparingTo("66.67");
    }

    private static Reading at(String date, int odometer) {
        return new Reading(LocalDate.parse(date), odometer);
    }
}
