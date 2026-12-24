package com.odolog.app.summary;

import java.time.LocalDate;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.CategoryCost;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.expense.domain.Expense;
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

    @Test
    @DisplayName("지출은 종류별로 합계와 건수를 함께 센다")
    void byCategoryCounts() {
        CostBreakdown costs = CostBreakdown.of(List.of(), List.of(), List.of(
                expense(ExpenseCategory.PARKING, 3000), expense(ExpenseCategory.INSURANCE, 850000),
                expense(ExpenseCategory.PARKING, 2000)), "KRW");

        assertThat(costs.byCategory()).containsExactly(
                new CategoryCost(ExpenseCategory.INSURANCE, 850000, 1),
                new CategoryCost(ExpenseCategory.PARKING, 5000, 2));
    }

    private static Expense expense(ExpenseCategory category, int amount) {
        return new Expense(null, category, amount, "KRW", LocalDate.of(2026, 1, 1), null);
    }
}
