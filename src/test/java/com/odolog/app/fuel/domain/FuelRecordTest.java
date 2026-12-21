package com.odolog.app.fuel.domain;

import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/** 주유·충전 기록의 칸 규칙 */
class FuelRecordTest {

    private final Vehicle vehicle = new Vehicle(null, "12가3456", "현대", "아반떼", 2023);

    @Test
    @DisplayName("양은 에너지에 맞는 칸으로 들어가고 다른 칸은 비어 있다 — 만들 때와 고칠 때 모두")
    void amountGoesToEnergyField() {
        FuelRecord fuel = new FuelRecord(vehicle, Energy.FUEL, LocalDate.of(2026, 9, 1), 1000,
                new BigDecimal("40.00"), null, "KRW", null);
        assertThat(fuel.getLiters()).isEqualByComparingTo("40.00");
        assertThat(fuel.getKwh()).isNull();
        fuel.changeAmount(new BigDecimal("35.00"));
        assertThat(fuel.getLiters()).isEqualByComparingTo("35.00");
        assertThat(fuel.getKwh()).isNull();
        assertThat(fuel.getAmount()).isEqualByComparingTo("35.00");

        FuelRecord charge = new FuelRecord(vehicle, Energy.ELECTRIC, LocalDate.of(2026, 9, 1), 1000,
                new BigDecimal("50.00"), null, "KRW", null);
        assertThat(charge.getKwh()).isEqualByComparingTo("50.00");
        assertThat(charge.getLiters()).isNull();
        charge.changeAmount(new BigDecimal("45.00"));
        assertThat(charge.getKwh()).isEqualByComparingTo("45.00");
        assertThat(charge.getLiters()).isNull();
        assertThat(charge.getAmount()).isEqualByComparingTo("45.00");
    }

    @Test
    @DisplayName("총액을 처음 채울 때만 지금 통화로 바뀌고, 있던 총액을 고치거나 지우면 통화는 그대로")
    void changeTotalCostCurrency() {
        FuelRecord record = new FuelRecord(vehicle, LocalDate.of(2026, 9, 1), 1000, null, null, "KRW", null);
        record.changeTotalCost(null, "USD");
        assertThat(record.getCurrency()).isEqualTo("KRW");
        record.changeTotalCost(5000, "USD");
        assertThat(record.getCurrency()).isEqualTo("USD");

        record.changeTotalCost(6000, "JPY");
        assertThat(record.getCurrency()).isEqualTo("USD");
        assertThat(record.getTotalCost()).isEqualTo(6000);
        record.changeTotalCost(null, "JPY");
        assertThat(record.getCurrency()).isEqualTo("USD");
        assertThat(record.getTotalCost()).isNull();
    }

    @Test
    @DisplayName("새 기록은 가득 주유이고 기준점이 아니다")
    void defaults() {
        FuelRecord record = new FuelRecord(vehicle, LocalDate.of(2026, 9, 1), 1000, null, null, "KRW", null);
        assertThat(record.isFullTank()).isTrue();
        assertThat(record.isResetPoint()).isFalse();
        assertThat(record.getEnergy()).isEqualTo(Energy.FUEL);
        assertThat(record.getPublicId()).hasSize(12);
    }
}
