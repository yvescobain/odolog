package com.odolog.app.summary;

import com.odolog.app.summary.dto.response.HomeSummaryResponse.MonthlyCost;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.YearMonth;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** 거르기·합계·묶기는 HomeSummaryServiceTest 가 봄. 여기는 새로 받는 시작 달만 */
class CostBreakdownTest {

    @Test
    @DisplayName("기록이 없어도 준 달부터 준 칸 수만큼 0 으로 채운다")
    void monthlyFromGivenStart() {
        CostBreakdown costs = CostBreakdown.of(List.of(), List.of(), List.of(), "KRW");

        List<MonthlyCost> monthly = costs.monthly(YearMonth.of(2026, 1), 12);

        assertThat(monthly).hasSize(12);
        assertThat(monthly.get(0).month()).isEqualTo("2026-01");
        assertThat(monthly.get(11).month()).isEqualTo("2026-12");
        assertThat(monthly).allSatisfy(month -> {
            assertThat(month.cost()).isZero();
            assertThat(month.count()).isZero();
        });
        assertThat(costs.totalCost()).isZero();
    }
}
