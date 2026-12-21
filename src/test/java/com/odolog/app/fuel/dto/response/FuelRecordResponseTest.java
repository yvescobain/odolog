package com.odolog.app.fuel.dto.response;

import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.fuel.domain.FuelAnomaly;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.fuel.domain.FuelSegment;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** 목록 행 하나의 단가·거리·표시 */
class FuelRecordResponseTest {

    private final Vehicle vehicle = new Vehicle(null, "12가3456", "현대", "아반떼", 2023);
    private final FuelAnomaly.Baseline baseline = FuelAnomaly.baselineOf(Energy.FUEL, List.of());

    private FuelRecord record(int odometer, String liters, Integer cost, LocalDate date) {
        return new FuelRecord(vehicle, date, odometer, liters == null ? null : new BigDecimal(liters), cost, "KRW", null);
    }

    private FuelRecordResponse of(FuelRecord record, FuelRecord previous) {
        return FuelRecordResponse.of(record, previous, null, FuelSegment.LitersUse.NONE, null, baseline);
    }

    @Test
    @DisplayName("단가는 총액 ÷ 양을 반올림, 둘 중 하나가 없거나 양이 0 이면 없다")
    void pricePerLiter() {
        LocalDate day = LocalDate.of(2026, 9, 1);
        assertThat(of(record(1000, "3", 1000, day), null).pricePerLiter()).isEqualTo(333L);
        assertThat(of(record(1000, "3", 2000, day), null).pricePerLiter()).isEqualTo(667L);
        assertThat(of(record(1000, null, 1000, day), null).pricePerLiter()).isNull();
        assertThat(of(record(1000, "3", null, day), null).pricePerLiter()).isNull();
        assertThat(of(record(1000, "0", 1000, day), null).pricePerLiter()).isNull();
    }

    @Test
    @DisplayName("단가는 int 를 넘어도 넘치지 않는다 — 20억 ÷ 0.01L")
    void pricePerLiterIsLong() {
        assertThat(of(record(1000, "0.01", 2_000_000_000, LocalDate.of(2026, 9, 1)), null).pricePerLiter())
                .isEqualTo(200_000_000_000L);
    }

    @Test
    @DisplayName("구간이 없으면 거리는 직전보다 컸을 때만, 기준점·첫 기록·같은 주행거리는 없다")
    void distanceWithoutSegment() {
        LocalDate day = LocalDate.of(2026, 9, 1);
        FuelRecord previous = record(1000, "40", null, day);
        assertThat(of(record(1500, null, null, day), previous).distance()).isEqualTo(500);
        assertThat(of(record(1500, null, null, day), null).distance()).isNull();
        assertThat(of(record(1000, null, null, day), previous).distance()).isNull();

        FuelRecord reset = record(1500, null, null, day);
        reset.changeResetPoint(true);
        assertThat(of(reset, previous).distance()).isNull();
    }

    @Test
    @DisplayName("주행거리가 더 큰데 날짜가 이르면 표시, 같은 주행거리면 순서일 뿐이라 표시하지 않는다")
    void dateBeforePrevious() {
        FuelRecord previous = record(1000, "40", null, LocalDate.of(2026, 9, 10));
        assertThat(of(record(1500, "30", null, LocalDate.of(2026, 9, 1)), previous).dateBeforePrevious()).isTrue();
        assertThat(of(record(1000, "30", null, LocalDate.of(2026, 9, 1)), previous).dateBeforePrevious()).isFalse();
        assertThat(of(record(1500, "30", null, LocalDate.of(2026, 9, 10)), previous).dateBeforePrevious()).isFalse();
        assertThat(of(record(1500, "30", null, LocalDate.of(2026, 9, 1)), null).dateBeforePrevious()).isFalse();
    }
}
