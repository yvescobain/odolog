package com.odolog.app.account;

import com.odolog.app.account.dto.request.AccountRestoreRequest;
import com.odolog.app.common.validation.InputText;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.renewal.domain.Renewal;

import java.math.BigDecimal;

/**
 * 가져오기 중복 판정 열쇠. JSON 에 id 가 없어 내용으로 판정
 * 정비: 종류(만든 종류 이름)·날짜·주행거리·비용·통화·설명 / 주유: 날짜·주행거리·주유량·금액·통화 / 지출: 종류·날짜·금액·통화·메모
 * 일정: 종류·이름·마감일·반복
 * 유종은 넣지 않음. 유종을 채우기 전의 백업을 다시 넣어도 같은 주유로 보게
 * 날짜·주행거리만 보면 같은 날의 서로 다른 기록(와이퍼·경적 수리, 두 번 나눠 넣은 주유)을 하나로 봄
 */
final class RestoreKeys {

    private RestoreKeys() {
    }

    // 저장된 설명도 같은 규칙으로 정리. 정리 규칙 이전에 저장된 값과 파일 값의 비교 기준 통일
    static String of(MaintenanceRecord record) {
        return record.getType() + "|" + (record.getCustomType() == null ? null : record.getCustomType().getName())
                + "|" + record.getServiceDate() + "|" + record.getServiceOdometer()
                + "|" + record.getCost() + "|" + record.getCurrency()
                + "|" + InputText.optional(record.getDescription());
    }

    static String of(Renewal renewal) {
        return renewal.getKind() + "|" + InputText.optional(renewal.getName()) + "|" + renewal.getDueDate()
                + "|" + renewal.getRepeatMonths();
    }

    /** 이름은 이미 정리한 값(Renewal.cleanName) */
    static String of(AccountRestoreRequest.RenewalData renewal, String name) {
        return renewal.kind() + "|" + name + "|" + renewal.dueDate() + "|" + renewal.repeatMonths();
    }

    /**
     * customTypeName 은 이어 붙일 종류의 저장된 이름(없으면 null). DB 의 이름과 같은 철자로 비교
     * description 은 저장할 설명(정리했고, 못 찾은 종류 이름을 붙인 값)
     */
    static String of(AccountRestoreRequest.MaintenanceData record, String customTypeName, String currency,
                     String description) {
        ServiceType type = customTypeName == null ? record.type() : ServiceType.OTHER;
        return type + "|" + customTypeName + "|" + record.serviceDate() + "|" + record.serviceOdometer()
                + "|" + record.cost() + "|" + currency + "|" + description;
    }

    static String of(FuelRecord record) {
        return record.getEnergy() + "|" + record.getFueledAt() + "|" + record.getOdometer()
                + "|" + litersKey(record.getAmount()) + "|" + record.getTotalCost() + "|" + record.getCurrency();
    }

    static String of(AccountRestoreRequest.FuelData record, String currency) {
        return record.energyOrFuel() + "|" + record.fueledAt() + "|" + record.odometer()
                + "|" + litersKey(record.amount()) + "|" + record.totalCost() + "|" + currency;
    }

    static String of(Expense expense) {
        return expense.getCategory() + "|" + expense.getExpenseDate() + "|" + expense.getAmount()
                + "|" + expense.getCurrency() + "|" + InputText.optional(expense.getMemo());
    }

    static String of(AccountRestoreRequest.ExpenseData expense, String currency) {
        return expense.category() + "|" + expense.expenseDate() + "|" + expense.amount()
                + "|" + currency + "|" + InputText.optional(expense.memo());
    }

    /** DB 는 32.40, 파일은 32.4 일 수 있어 자릿수 맞춤 */
    private static String litersKey(BigDecimal liters) {
        return liters == null ? "null" : liters.stripTrailingZeros().toPlainString();
    }
}
