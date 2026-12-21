package com.odolog.app.fuel.domain;

import com.odolog.app.fuel.domain.FuelSegment.LitersUse;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** 기록마다 주유량이 들어간 구간. 목록 행 안내의 근거 */
class FuelSegmentTest {

    private final Vehicle vehicle = new Vehicle(null, "12가3456", "현대", "아반떼", 2023);
    private long nextId = 1;

    /** id 는 넣은 순서. 같은 주행거리에서는 id 순서가 곧 기록 순서 */
    private FuelRecord full(int odometer, String liters) {
        FuelRecord record = new FuelRecord(vehicle, LocalDate.of(2026, 9, 1), odometer,
                liters == null ? null : new BigDecimal(liters), 80000, "KRW", null);
        ReflectionTestUtils.setField(record, "id", nextId++);
        return record;
    }

    private FuelRecord partial(int odometer, String liters) {
        FuelRecord record = full(odometer, liters);
        record.changeFullTank(false);
        return record;
    }

    private LitersUse useOf(List<FuelRecord> records, FuelRecord record) {
        Map<Long, LitersUse> uses = FuelSegment.litersUses(records);
        return uses.getOrDefault(record.getId(), LitersUse.NONE);
    }

    @Test
    @DisplayName("가득과 다음 가득 사이의 덜 채운 주유는 다음 구간에 들어간다")
    void partialBetweenFullsGoesToNext() {
        FuelRecord start = full(10000, "40.00");
        FuelRecord between = partial(10300, "10.00");
        FuelRecord closing = full(10600, "30.00");
        List<FuelRecord> records = List.of(start, between, closing);

        assertThat(useOf(records, start)).isEqualTo(LitersUse.NONE);
        assertThat(useOf(records, between)).isEqualTo(LitersUse.NEXT);
        assertThat(useOf(records, closing)).isEqualTo(LitersUse.CLOSING);
    }

    @Test
    @DisplayName("출발 주행거리에서 덜 채운 양은 어느 구간에도 안 들어간다")
    void partialAtStartOdometerIsNotCounted() {
        FuelRecord start = full(10000, "40.00");
        FuelRecord topUp = partial(10000, "5.00");
        FuelRecord closing = full(10500, "30.00");
        List<FuelRecord> records = List.of(start, topUp, closing);

        assertThat(useOf(records, topUp)).isEqualTo(LitersUse.NONE);
        assertThat(FuelSegment.between(records)).singleElement()
                .satisfies(segment -> assertThat(segment.amount()).isEqualByComparingTo("30.00"));
    }

    @Test
    @DisplayName("첫 기록 하나만 덜 채움이면 그 양은 어느 구간에도 안 들어간다")
    void firstPartialIsNotCounted() {
        FuelRecord first = partial(10000, "20.00");
        FuelRecord next = full(10500, "30.00");
        List<FuelRecord> records = List.of(first, next);

        assertThat(useOf(records, first)).isEqualTo(LitersUse.NONE);
        assertThat(useOf(records, next)).isEqualTo(LitersUse.NONE);
    }

    @Test
    @DisplayName("가득으로 닫은 뒤 같은 주행거리의 덜 채움은 방금 닫힌 구간에 들어간다")
    void partialAfterClosingFullGoesToPrevious() {
        FuelRecord start = full(10000, "40.00");
        FuelRecord closing = full(10500, "25.00");
        FuelRecord topUp = partial(10500, "5.00");
        List<FuelRecord> records = List.of(start, closing, topUp, full(11000, "25.00"));

        assertThat(useOf(records, closing)).isEqualTo(LitersUse.CLOSING);
        assertThat(useOf(records, topUp)).isEqualTo(LitersUse.PREVIOUS);
    }

    @Test
    @DisplayName("아직 가득 주유가 없는 덜 채움은 이어 갈 수 있으면 다음, 출발이 덜 채움이면 없음")
    void pendingPartial() {
        FuelRecord fromFull = partial(10300, "10.00");
        assertThat(useOf(List.of(full(10000, "40.00"), fromFull), fromFull)).isEqualTo(LitersUse.NEXT);

        FuelRecord fromPartial = partial(10300, "10.00");
        assertThat(useOf(List.of(partial(10000, "40.00"), fromPartial), fromPartial)).isEqualTo(LitersUse.NONE);
    }

    @Test
    @DisplayName("덜 채운 기준점과 같은 주행거리에 가득이 있으면 어느 쪽을 먼저 적었든 다음 구간을 낸다")
    void partialResetPointWithFullAtSameOdometerIgnoresOrder() {
        // 기준점을 나중에 적음
        FuelRecord fullFirst = full(20000, "30.00");
        FuelRecord resetAfter = partial(20000, "5.00");
        resetAfter.changeResetPoint(true);
        List<FuelRecord> fullThenReset = List.of(full(10000, "40.00"), fullFirst, resetAfter, full(20500, "25.00"));

        // 기준점을 먼저 적음
        FuelRecord resetBefore = partial(20000, "5.00");
        resetBefore.changeResetPoint(true);
        List<FuelRecord> resetThenFull = List.of(full(10000, "40.00"), resetBefore, full(20000, "30.00"), full(20500, "25.00"));

        assertThat(FuelSegment.between(fullThenReset)).last()
                .satisfies(segment -> assertThat(segment.efficiency()).isEqualByComparingTo("20.00"));
        assertThat(FuelSegment.between(resetThenFull)).last()
                .satisfies(segment -> assertThat(segment.efficiency()).isEqualByComparingTo("20.00"));
    }

    @Test
    @DisplayName("가득 주유인데 연비가 없으면 이유를 남긴다 — 출발이 덜 채움인지, 구간 안의 주유량을 모르는지")
    void gapReasons() {
        // 출발이 덜 채움
        FuelRecord afterPartial = full(10500, "30.00");
        assertThat(FuelSegment.gaps(List.of(partial(10000, "40.00"), afterPartial)))
                .containsEntry(afterPartial.getId(), FuelSegment.Gap.START_NOT_FULL);

        // 같은 주행거리로 이어 넣은 주유량을 모름. 앞 기록은 가득이라 출발 문제가 아님
        FuelRecord closing = full(11500, "30.00");
        List<FuelRecord> unknownSplit = List.of(full(11000, "40.00"), closing, full(11500, null), full(12000, "35.00"));
        assertThat(FuelSegment.gaps(unknownSplit)).containsEntry(closing.getId(), FuelSegment.Gap.LITERS_UNKNOWN);

        // 사이에 덜 채운 주유량을 모름
        FuelRecord afterUnknownPartial = full(13600, "30.00");
        List<FuelRecord> unknownPartial = List.of(full(13000, "40.00"), partial(13300, null), afterUnknownPartial);
        assertThat(FuelSegment.gaps(unknownPartial)).containsEntry(afterUnknownPartial.getId(), FuelSegment.Gap.LITERS_UNKNOWN);

        // 연비가 나온 구간은 이유 없음
        assertThat(FuelSegment.gaps(unknownSplit)).doesNotContainKey(unknownSplit.get(3).getId());
    }

    @Test
    @DisplayName("빈 목록과 한 건뿐인 목록은 구간·쓰임·이유가 모두 없다")
    void emptyAndSingle() {
        assertThat(FuelSegment.between(List.of())).isEmpty();
        assertThat(FuelSegment.litersUses(List.of())).isEmpty();
        FuelRecord only = full(10000, "40.00");
        assertThat(FuelSegment.between(List.of(only))).isEmpty();
        assertThat(FuelSegment.gaps(List.of(only))).isEmpty();
        assertThat(FuelSegment.byClosingRecord(List.of(only))).isEmpty();
    }

    @Test
    @DisplayName("출발이 덜 채움이고 같은 주행거리에 이어 넣은 것도 덜 채움이면 출발은 여전히 덜 채움")
    void startStaysNotFullWithPartialTopUp() {
        FuelRecord closing = full(10500, "30.00");
        List<FuelRecord> records = List.of(partial(10000, "40.00"), partial(10000, "5.00"), closing);

        assertThat(FuelSegment.between(records)).isEmpty();
        assertThat(FuelSegment.gaps(records)).containsEntry(closing.getId(), FuelSegment.Gap.START_NOT_FULL);
    }

    @Test
    @DisplayName("출발이 덜 채움이어도 같은 주행거리에 이어 넣은 가득이 있으면 구간을 낸다")
    void startBecomesFullWithFullTopUp() {
        FuelRecord closing = full(10500, "25.00");
        List<FuelRecord> records = List.of(partial(10000, "40.00"), full(10000, "5.00"), closing);

        assertThat(FuelSegment.byClosingRecord(records)).containsKey(closing.getId());
        assertThat(FuelSegment.byClosingRecord(records).get(closing.getId()).efficiency()).isEqualByComparingTo("20.00");
    }

    @Test
    @DisplayName("사이의 덜 채움 중 하나라도 양을 모르면 뒤에 아는 양이 와도 구간은 모른다")
    void unknownPartialStaysUnknown() {
        FuelRecord unknown = partial(10200, null);
        FuelRecord known = partial(10400, "10.00");
        FuelRecord closing = full(10600, "30.00");
        List<FuelRecord> records = List.of(full(10000, "40.00"), unknown, known, closing);

        assertThat(FuelSegment.between(records)).isEmpty();
        assertThat(FuelSegment.gaps(records)).containsEntry(closing.getId(), FuelSegment.Gap.LITERS_UNKNOWN);
        assertThat(useOf(records, unknown)).isEqualTo(LitersUse.NONE);
        assertThat(useOf(records, known)).isEqualTo(LitersUse.NONE);
    }

    @Test
    @DisplayName("닫히지 않은 덜 채움의 양을 모르면 다음으로 넘기지 않는다")
    void pendingUnknownPartialIsNone() {
        FuelRecord unknown = partial(10200, null);
        FuelRecord known = partial(10400, "10.00");
        List<FuelRecord> records = List.of(full(10000, "40.00"), unknown, known);

        assertThat(useOf(records, unknown)).isEqualTo(LitersUse.NONE);
        assertThat(useOf(records, known)).isEqualTo(LitersUse.NONE);
    }

    @Test
    @DisplayName("구간에 넣은 양이 0 이면 나누지 않고 양을 모르는 것으로 둔다")
    void zeroAmountIsNotDivided() {
        FuelRecord closing = full(10500, "0");
        List<FuelRecord> records = List.of(full(10000, "40.00"), closing);

        assertThat(FuelSegment.between(records)).isEmpty();
        assertThat(FuelSegment.gaps(records)).containsEntry(closing.getId(), FuelSegment.Gap.LITERS_UNKNOWN);
    }

    @Test
    @DisplayName("가득 기준점 뒤의 구간은 기준점에서 출발하고, 기준점 앞의 덜 채움은 버린다")
    void fullResetPointStartsFresh() {
        FuelRecord dropped = partial(10300, "10.00");
        FuelRecord reset = full(20000, "40.00");
        reset.changeResetPoint(true);
        FuelRecord closing = full(20400, "20.00");
        List<FuelRecord> records = List.of(full(10000, "40.00"), dropped, reset, closing);

        assertThat(FuelSegment.between(records)).singleElement()
                .satisfies(segment -> {
                    assertThat(segment.to()).isSameAs(closing);
                    assertThat(segment.distance()).isEqualTo(400);
                    assertThat(segment.efficiency()).isEqualByComparingTo("20.00");
                });
        assertThat(useOf(records, dropped)).isEqualTo(LitersUse.NONE);
        assertThat(useOf(records, reset)).isEqualTo(LitersUse.NONE);
    }

    @Test
    @DisplayName("덜 채운 기준점 앞의 같은 주행거리 기록이 모두 덜 채움이면 출발은 덜 채움")
    void partialResetPointAfterPartialsAtSameOdometer() {
        FuelRecord reset = partial(20000, "5.00");
        reset.changeResetPoint(true);
        FuelRecord closing = full(20500, "25.00");
        List<FuelRecord> records = List.of(full(10000, "40.00"), partial(20000, "30.00"), reset, closing);

        assertThat(FuelSegment.between(records)).hasSize(0);
        assertThat(FuelSegment.gaps(records)).containsEntry(closing.getId(), FuelSegment.Gap.START_NOT_FULL);
    }

    @Test
    @DisplayName("덜 채운 기준점이 첫 기록이면 앞을 보지 않고 덜 채움으로 출발한다")
    void partialResetPointAtFirstDifferentOdometer() {
        FuelRecord reset = partial(20000, "5.00");
        reset.changeResetPoint(true);
        FuelRecord closing = full(20500, "25.00");
        List<FuelRecord> records = List.of(full(10000, "40.00"), reset, closing);

        assertThat(FuelSegment.gaps(records)).containsEntry(closing.getId(), FuelSegment.Gap.START_NOT_FULL);
    }

    @Test
    @DisplayName("가득으로 닫은 뒤 같은 주행거리에 이어 넣은 양은 닫는 구간에 더해 나눈다")
    void splitClosingAddsAmounts() {
        FuelRecord closing = full(10500, "20.00");
        FuelRecord split = partial(10500, "5.00");
        List<FuelRecord> records = List.of(full(10000, "40.00"), closing, split);

        assertThat(FuelSegment.between(records)).singleElement()
                .satisfies(segment -> assertThat(segment.amount()).isEqualByComparingTo("25.00"));
        assertThat(useOf(records, split)).isEqualTo(LitersUse.PREVIOUS);
    }

    @Test
    @DisplayName("닫는 주행거리 뒤에 같은 값의 기준점이 오면 기준점은 닫는 묶음에 넣지 않는다")
    void resetPointAtClosingOdometerStartsNewGroup() {
        FuelRecord closing = full(10500, "25.00");
        FuelRecord reset = full(10500, "7.00");
        reset.changeResetPoint(true);
        FuelRecord next = full(10900, "20.00");
        List<FuelRecord> records = List.of(full(10000, "40.00"), closing, reset, next);

        List<FuelSegment> segments = FuelSegment.between(records);
        assertThat(segments).hasSize(2);
        assertThat(segments.get(0).amount()).isEqualByComparingTo("25.00");
        assertThat(segments.get(1).distance()).isEqualTo(400);
    }

    @Test
    @DisplayName("에너지로 거르면 순서는 그대로, 다른 에너지는 빠진다")
    void onlyKeepsOrder() {
        FuelRecord a = full(10000, "40.00");
        FuelRecord b = full(10500, "30.00");
        assertThat(FuelSegment.only(Energy.FUEL, List.of(a, b))).containsExactly(a, b);
        assertThat(FuelSegment.only(Energy.ELECTRIC, List.of(a, b))).isEmpty();
    }

    @Test
    @DisplayName("연비는 소수 둘째 자리에서 반올림한다")
    void divideRoundsHalfUp() {
        assertThat(FuelSegment.divide(100, new BigDecimal("3"))).isEqualByComparingTo("33.33");
        assertThat(FuelSegment.divide(200, new BigDecimal("3"))).isEqualByComparingTo("66.67");
        assertThat(FuelSegment.divide(1, new BigDecimal("8"))).isEqualByComparingTo("0.13");
    }

    @Test
    @DisplayName("닫는 주행거리와 같은 값의 기준점은 닫는 묶음의 양으로 세지 않는다 — 출발 전의 양")
    void resetPointAtClosingOdometerIsNotPreviousLiters() {
        FuelRecord closing = full(10500, "25.00");
        FuelRecord reset = partial(10500, "7.00");
        reset.changeResetPoint(true);
        List<FuelRecord> records = List.of(full(10000, "40.00"), closing, reset, full(10900, "20.00"));

        assertThat(useOf(records, closing)).isEqualTo(LitersUse.CLOSING);
        assertThat(useOf(records, reset)).isEqualTo(LitersUse.NONE);
    }

    @Test
    @DisplayName("닫는 양을 더할 때 같은 주행거리의 기준점에서 멈춘다 — 기준점의 양을 몰라도 앞 구간은 그대로")
    void closingLitersStopAtResetPoint() {
        FuelRecord reset = full(10500, null);
        reset.changeResetPoint(true);
        List<FuelRecord> records = List.of(full(10000, "40.00"), full(10500, "25.00"), reset, full(10900, "20.00"));

        assertThat(FuelSegment.between(records)).first()
                .satisfies(segment -> assertThat(segment.amount()).isEqualByComparingTo("25.00"));
    }

    @Test
    @DisplayName("덜 채운 기준점 앞의 같은 주행거리 기록을 맨 앞(0번)까지 본다")
    void fullBeforeLooksAtFirstRecord() {
        FuelRecord reset = partial(10000, "5.00");
        reset.changeResetPoint(true);
        List<FuelRecord> afterFull = List.of(full(10000, "40.00"), reset, full(10500, "25.00"));
        assertThat(FuelSegment.between(afterFull)).hasSize(1);

        FuelRecord reset2 = partial(10000, "5.00");
        reset2.changeResetPoint(true);
        FuelRecord closing = full(10500, "25.00");
        List<FuelRecord> afterPartial = List.of(partial(10000, "30.00"), reset2, closing);
        assertThat(FuelSegment.between(afterPartial)).isEmpty();
        assertThat(FuelSegment.gaps(afterPartial)).containsEntry(closing.getId(), FuelSegment.Gap.START_NOT_FULL);
    }

    @Test
    @DisplayName("나눠 넣은 닫는 양 가운데 하나를 모르면 그 뒤 양이 있어도 모름 — 연비를 내지 않는다")
    void unknownSplitInTheMiddleMakesClosingUnknown() {
        FuelRecord closing = full(10500, "20.00");
        List<FuelRecord> records = List.of(full(10000, "40.00"), closing, partial(10500, null), partial(10500, "5.00"));

        assertThat(FuelSegment.between(records)).isEmpty();
        assertThat(FuelSegment.gaps(records)).containsEntry(closing.getId(), FuelSegment.Gap.LITERS_UNKNOWN);
    }
}
