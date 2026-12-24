package com.odolog.app.summary;

import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.CategoryCost;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.MonthlyCost;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.TypeCost;

import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 한 통화로 더한 유지비. 홈 요약과 연간 리포트 공용
 * 어느 차·어느 기간인지는 부르는 쪽이 기록을 골라 넘김
 *
 * @param records            이 통화이거나 금액이 빈 정비
 * @param fuels              이 통화이거나 금액이 빈 주유·충전
 * @param expenses           이 통화인 지출
 * @param otherCurrencyCount 통화가 달라 뺀 기록 수
 */
record CostBreakdown(List<MaintenanceRecord> records, List<FuelRecord> fuels, List<Expense> expenses,
                     int otherCurrencyCount) {

    /** 통화가 다른 금액은 더할 수 없어 제외. 금액이 빈 기록은 남김. 빼면 건수에서 말없이 사라짐 */
    static CostBreakdown of(List<MaintenanceRecord> records, List<FuelRecord> fuels, List<Expense> expenses,
                            String currency) {
        List<MaintenanceRecord> pricedRecords = records.stream()
                .filter(record -> record.getCost() == null || currency.equals(record.getCurrency()))
                .toList();
        List<FuelRecord> pricedFuels = fuels.stream()
                .filter(record -> record.getTotalCost() == null || currency.equals(record.getCurrency()))
                .toList();
        // 지출은 금액이 늘 있어 통화로만 거름
        List<Expense> pricedExpenses = expenses.stream()
                .filter(expense -> currency.equals(expense.getCurrency()))
                .toList();

        // 걸러진 것은 전부 다른 통화
        int otherCurrency = records.size() - pricedRecords.size()
                + fuels.size() - pricedFuels.size()
                + expenses.size() - pricedExpenses.size();
        return new CostBreakdown(pricedRecords, pricedFuels, pricedExpenses, otherCurrency);
    }

    long maintenanceCost() {
        return records.stream().mapToLong(MaintenanceRecord::costOrZero).sum();
    }

    long fuelCost() {
        return fuels.stream().mapToLong(FuelRecord::totalCostOrZero).sum();
    }

    long expenseCost() {
        return expenses.stream().mapToLong(Expense::getAmount).sum();
    }

    long totalCost() {
        return maintenanceCost() + fuelCost() + expenseCost();
    }

    /** 금액을 적은 기록이 하나라도 있는지. 없으면 합계 0 은 0원이 아니라 모름 */
    boolean hasPrice() {
        return !expenses.isEmpty()
                || records.stream().anyMatch(record -> record.getCost() != null)
                || fuels.stream().anyMatch(fuel -> fuel.getTotalCost() != null);
    }

    /** start 부터 months 칸. 빈 달도 0 으로 채움. 가로축 등간격 유지 */
    List<MonthlyCost> monthly(YearMonth start, int months) {
        record Bucket(long maintenance, long fuel, long expense, int count) {
        }
        Bucket empty = new Bucket(0, 0, 0, 0);

        Map<YearMonth, Bucket> buckets = new LinkedHashMap<>();
        for (MaintenanceRecord record : records) {
            YearMonth key = YearMonth.from(record.getServiceDate());
            Bucket bucket = buckets.getOrDefault(key, empty);
            buckets.put(key, new Bucket(bucket.maintenance() + record.costOrZero(), bucket.fuel(),
                    bucket.expense(), bucket.count() + 1));
        }
        for (FuelRecord record : fuels) {
            YearMonth key = YearMonth.from(record.getFueledAt());
            Bucket bucket = buckets.getOrDefault(key, empty);
            buckets.put(key, new Bucket(bucket.maintenance(),
                    bucket.fuel() + record.totalCostOrZero(), bucket.expense(), bucket.count() + 1));
        }
        for (Expense expense : expenses) {
            YearMonth key = YearMonth.from(expense.getExpenseDate());
            Bucket bucket = buckets.getOrDefault(key, empty);
            buckets.put(key, new Bucket(bucket.maintenance(), bucket.fuel(),
                    bucket.expense() + expense.getAmount(), bucket.count() + 1));
        }

        List<MonthlyCost> monthly = new ArrayList<>(months);
        for (int i = 0; i < months; i++) {
            YearMonth month = start.plusMonths(i);
            Bucket bucket = buckets.getOrDefault(month, empty);
            monthly.add(new MonthlyCost(month.toString(),
                    bucket.maintenance() + bucket.fuel() + bucket.expense(),
                    bucket.maintenance(), bucket.fuel(), bucket.expense(), bucket.count()));
        }
        return monthly;
    }

    /** 기록 있는 종류만. 만든 종류는 종류마다 따로(공개 id 로 묶음) */
    List<TypeCost> byType() {
        record Key(ServiceType type, String customId, String customName) {
        }
        Map<Key, long[]> sums = new LinkedHashMap<>();
        for (MaintenanceRecord record : records) {
            Key key = record.getCustomType() == null
                    ? new Key(record.getType(), null, null)
                    : new Key(ServiceType.OTHER, record.getCustomType().getPublicId(), record.getCustomType().getName());
            long[] entry = sums.computeIfAbsent(key, ignored -> new long[3]);
            entry[0] += record.costOrZero();
            entry[1]++;
            if (record.getCost() != null) {
                entry[2]++;
            }
        }

        return sums.entrySet().stream()
                .map(entry -> new TypeCost(entry.getKey().type(), entry.getValue()[0],
                        (int) entry.getValue()[1], (int) entry.getValue()[2], entry.getKey().customName()))
                // 같은 금액이면 종류 선언 순, 만든 종류는 이름 순
                .sorted(Comparator.comparingLong(TypeCost::cost).reversed()
                        .thenComparing(TypeCost::type)
                        .thenComparing(TypeCost::customTypeName, Comparator.nullsFirst(Comparator.naturalOrder())))
                .toList();
    }

    /** 기록 있는 지출 종류만, 금액 내림차순 */
    List<CategoryCost> byCategory() {
        Map<ExpenseCategory, long[]> sums = new EnumMap<>(ExpenseCategory.class);
        for (Expense expense : expenses) {
            long[] entry = sums.computeIfAbsent(expense.getCategory(), key -> new long[2]);
            entry[0] += expense.getAmount();
            entry[1]++;
        }

        return sums.entrySet().stream()
                .map(entry -> new CategoryCost(entry.getKey(), entry.getValue()[0], (int) entry.getValue()[1]))
                .sorted(Comparator.comparingLong(CategoryCost::cost).reversed())
                .toList();
    }
}
