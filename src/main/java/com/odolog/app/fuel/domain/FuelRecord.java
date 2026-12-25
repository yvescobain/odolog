package com.odolog.app.fuel.domain;

import com.odolog.app.common.domain.BaseTimeEntity;
import com.odolog.app.common.domain.IdempotencyKey;
import com.odolog.app.common.domain.PublicId;
import com.odolog.app.vehicle.domain.FuelType;
import com.odolog.app.vehicle.domain.Vehicle;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.ColumnDefault;

import java.math.BigDecimal;
import java.time.LocalDate;

/** 주유 한 건 */
@Entity
@Table(
        name = "fuel_records",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_fuel_records_public_id", columnNames = "public_id"),
                @UniqueConstraint(name = "uk_fuel_records_client_key", columnNames = {"client_key", "vehicle_id"})
        })
public class FuelRecord extends BaseTimeEntity {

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
            foreignKey = @ForeignKey(name = "fk_fuel_records_vehicle")
    )
    private Vehicle vehicle;

    @Column(name = "fueled_at", nullable = false)
    private LocalDate fueledAt;

    /** 주유·충전. 만든 뒤 바뀌지 않음(바꾸면 양의 단위가 L 과 kWh 사이에서 뒤바뀜) */
    @Convert(converter = Energy.Converter.class)
    @ColumnDefault("'FUEL'")
    @Column(nullable = false, updatable = false, length = 10)
    private Energy energy = Energy.FUEL;

    /** 넣은 유종. 모르거나 충전이면 null */
    @Convert(converter = FuelType.Converter.class)
    @Column(name = "fuel_type", length = 20)
    private FuelType fuelType;

    /** 주유 시점 계기판 값 */
    @Column(nullable = false)
    private int odometer;

    /**
     * 주유량(L), 최대 9999.99. double 은 합산 오차
     * 비울 수 있음. 0 은 "0L 주유" 라는 다른 뜻(원칙 8)
     */
    @Column(precision = 6, scale = 2)
    private BigDecimal liters;

    /** 충전량(kWh). 충전 기록만. 비울 수 있음 */
    @Column(precision = 6, scale = 2)
    private BigDecimal kwh;

    /**
     * 총 결제액(통화의 최소 단위). 단가 대신 총액 저장, 영수증과 일치
     * 비울 수 있어 Integer
     */
    @Column(name = "total_cost")
    private Integer totalCost;

    /** ISO 4217. 기록마다 저장, 사용자 설정을 바꿔도 옛 기록의 뜻 유지 */
    @ColumnDefault("'KRW'")
    @Column(nullable = false, length = 3)
    private String currency;

    @Column(length = 255)
    private String memo;

    /**
     * 연비 재계산 기준점. 여럿이면 최근 것 우선
     * @ColumnDefault: 기존 행의 기본값 명시
     */
    @ColumnDefault("false")
    @Column(name = "reset_point", nullable = false)
    private boolean resetPoint;

    /**
     * 가득 채웠는지. 덜 채운 주유의 양은 다음 가득 주유의 구간에 더해 연비 계산(V6)
     * 기본 true. 지금까지의 기록과 칸을 안 보낸 요청은 가득으로 봄
     */
    @ColumnDefault("true")
    @Column(name = "full_tank", nullable = false)
    private boolean fullTank = true;

    protected FuelRecord() {
    }

    /** 주유 */
    public FuelRecord(Vehicle vehicle, LocalDate fueledAt, int odometer, BigDecimal liters,
                      Integer totalCost, String currency, String memo) {
        this(vehicle, Energy.FUEL, fueledAt, odometer, liters, totalCost, currency, memo);
    }

    /** amount 는 에너지에 맞는 칸으로(주유 L, 충전 kWh) */
    public FuelRecord(Vehicle vehicle, Energy energy, LocalDate fueledAt, int odometer, BigDecimal amount,
                      Integer totalCost, String currency, String memo) {
        this.publicId = PublicId.generate();
        this.energy = energy;
        if (energy == Energy.ELECTRIC) {
            this.kwh = amount;
        } else {
            this.liters = amount;
        }
        this.vehicle = vehicle;
        this.fueledAt = fueledAt;
        this.odometer = odometer;
        this.totalCost = totalCost;
        this.currency = currency;
        this.memo = memo;
    }

    public void changeFueledAt(LocalDate fueledAt) {
        this.fueledAt = fueledAt;
    }

    public void changeOdometer(int odometer) {
        this.odometer = odometer;
    }

    /** 에너지에 맞는 칸. 주유는 L, 충전은 kWh */
    public void changeAmount(BigDecimal amount) {
        if (energy == Energy.ELECTRIC) {
            this.kwh = amount;
        } else {
            this.liters = amount;
        }
    }

    /** null 이면 모름. 충전 기록인지는 부르는 쪽이 확인 */
    public void changeFuelType(FuelType fuelType) {
        this.fuelType = fuelType;
    }

    public FuelType getFuelType() {
        return fuelType;
    }

    /** 비어 있던 금액을 처음 채우면 지금 통화로. 지킬 옛 금액이 없어 옛 통화에 묶일 이유가 없음 */
    public void changeTotalCost(Integer totalCost, String currentCurrency) {
        if (this.totalCost == null && totalCost != null) {
            this.currency = currentCurrency;
        }
        this.totalCost = totalCost;
    }

    public void changeMemo(String memo) {
        this.memo = memo;
    }

    public void changeResetPoint(boolean resetPoint) {
        this.resetPoint = resetPoint;
    }

    public void changeFullTank(boolean fullTank) {
        this.fullTank = fullTank;
    }

    public String getPublicId() {
        return publicId;
    }

    /** 저장 전에만. 번호는 만든 뒤 바뀌지 않음 */
    public void identifyBy(String clientKey) {
        this.clientKey = clientKey;
    }

    public Long getId() {
        return id;
    }

    public Vehicle getVehicle() {
        return vehicle;
    }

    public LocalDate getFueledAt() {
        return fueledAt;
    }

    public int getOdometer() {
        return odometer;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getLiters() {
        return liters;
    }

    public BigDecimal getKwh() {
        return kwh;
    }

    public Energy getEnergy() {
        return energy;
    }

    /** 넣은 양. 주유는 L, 충전은 kWh. 구간·효율 계산이 에너지와 무관하게 씀 */
    public BigDecimal getAmount() {
        return energy == Energy.ELECTRIC ? kwh : liters;
    }

    public Integer getTotalCost() {
        return totalCost;
    }

    /**
     * 합계용 금액. 안 적은 기록은 0
     * 단가·연비에서는 null 그대로 사용
     */
    public int totalCostOrZero() {
        return totalCost == null ? 0 : totalCost;
    }

    public String getMemo() {
        return memo;
    }

    public boolean isFullTank() {
        return fullTank;
    }

    public boolean isResetPoint() {
        return resetPoint;
    }
}
