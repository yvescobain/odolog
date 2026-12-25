package com.odolog.app.expense.domain;

import com.odolog.app.common.domain.BaseTimeEntity;
import com.odolog.app.common.domain.IdempotencyKey;
import com.odolog.app.common.domain.PublicId;
import com.odolog.app.vehicle.domain.Vehicle;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;

/** 정비·주유 밖의 차량 지출. 금액이 곧 기록의 뜻이라 필수 */
@Entity
@Table(
        name = "expenses",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_expenses_public_id", columnNames = "public_id"),
                @UniqueConstraint(name = "uk_expenses_client_key", columnNames = {"client_key", "vehicle_id"})
        })
public class Expense extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** URL·API 용 공개 id(규칙 9-1) */
    @Column(name = "public_id", nullable = false, updatable = false, length = PublicId.LENGTH,
            columnDefinition = PublicId.COLUMN_DEFINITION)
    private String publicId;

    /** 화면이 붙인 번호. 다시 보낸 요청을 알아보는 용도라 응답·내보내기에 싣지 않음 */
    @Column(name = IdempotencyKey.COLUMN, updatable = false, length = IdempotencyKey.LENGTH)
    private String clientKey;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(
            name = "vehicle_id",
            nullable = false,
            foreignKey = @ForeignKey(name = "fk_expenses_vehicle")
    )
    private Vehicle vehicle;

    // VARCHAR 매핑. 네이티브 enum 컬럼이면 종류를 더할 때마다 컬럼 정의 변경
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private ExpenseCategory category;

    /** 통화의 최소 단위(원·센트) */
    @Column(nullable = false)
    private int amount;

    /** ISO 4217. 기록마다 저장, 사용자 설정을 바꿔도 옛 기록의 뜻 유지 */
    @Column(nullable = false, length = 3)
    private String currency;

    @Column(name = "expense_date", nullable = false)
    private LocalDate expenseDate;

    @Column(length = 255)
    private String memo;

    protected Expense() {
    }

    public Expense(Vehicle vehicle, ExpenseCategory category, int amount, String currency,
                   LocalDate expenseDate, String memo) {
        this.publicId = PublicId.generate();
        this.vehicle = vehicle;
        this.category = category;
        this.amount = amount;
        this.currency = currency;
        this.expenseDate = expenseDate;
        this.memo = memo;
    }

    /** 저장 전에만. 번호는 만든 뒤 바뀌지 않음 */
    public void identifyBy(String clientKey) {
        this.clientKey = clientKey;
    }

    public Long getId() {
        return id;
    }

    public String getPublicId() {
        return publicId;
    }

    public Vehicle getVehicle() {
        return vehicle;
    }

    public ExpenseCategory getCategory() {
        return category;
    }

    public int getAmount() {
        return amount;
    }

    public String getCurrency() {
        return currency;
    }

    public LocalDate getExpenseDate() {
        return expenseDate;
    }

    public String getMemo() {
        return memo;
    }

    public void changeCategory(ExpenseCategory category) {
        this.category = category;
    }

    /** 통화는 그대로. 금액이 늘 있어 옛 통화로 적은 값을 지켜야 함 */
    public void changeAmount(int amount) {
        this.amount = amount;
    }

    public void changeExpenseDate(LocalDate expenseDate) {
        this.expenseDate = expenseDate;
    }

    public void changeMemo(String memo) {
        this.memo = memo;
    }
}
