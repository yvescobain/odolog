package com.odolog.app.maintenance.domain;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/** 만든 종류와 기록의 관계 */
class MaintenanceRecordTest {

    private final CustomServiceType dashcam = new CustomServiceType(null, "블랙박스 점검", null, 12);

    private MaintenanceRecord recordWith(String description) {
        return new MaintenanceRecord(null, ServiceType.ENGINE_OIL, dashcam, description, null, "KRW", null,
                LocalDate.of(2026, 3, 1));
    }

    @Test
    @DisplayName("만든 종류를 가리키는 기록은 종류가 늘 기타다")
    void customTypeForcesOther() {
        MaintenanceRecord record = recordWith(null);
        assertThat(record.getType()).isEqualTo(ServiceType.OTHER);

        record.changeType(ServiceType.TIRE, null);
        assertThat(record.getType()).isEqualTo(ServiceType.TIRE);
        assertThat(record.getCustomType()).isNull();

        record.changeType(ServiceType.TIRE, dashcam);
        assertThat(record.getType()).isEqualTo(ServiceType.OTHER);
    }

    @Test
    @DisplayName("종류를 지우면 기록은 기타로 남고 이름은 설명으로 옮겨진다")
    void detachMovesNameToDescription() {
        MaintenanceRecord empty = recordWith(null);
        empty.detachCustomType();
        assertThat(empty.getCustomType()).isNull();
        assertThat(empty.getDescription()).isEqualTo("블랙박스 점검");

        MaintenanceRecord described = recordWith("메모리 카드 교체");
        described.detachCustomType();
        assertThat(described.getDescription()).isEqualTo("블랙박스 점검 · 메모리 카드 교체");
    }

    @Test
    @DisplayName("설명 칸이 넘치면 이름을 붙이지 않고 설명을 지킨다")
    void detachKeepsLongDescription() {
        String longText = "가".repeat(250);
        MaintenanceRecord record = recordWith(longText);
        record.detachCustomType();
        assertThat(record.getDescription()).isEqualTo(longText);
    }

    @Test
    @DisplayName("만든 종류가 없는 기록에서 떼기는 아무것도 바꾸지 않는다")
    void detachWithoutCustomTypeIsNoOp() {
        MaintenanceRecord plain = new MaintenanceRecord(null, ServiceType.TIRE, null, "앞바퀴", null, "KRW", null,
                LocalDate.of(2026, 3, 1));
        plain.detachCustomType();
        assertThat(plain.getDescription()).isEqualTo("앞바퀴");
        assertThat(plain.getType()).isEqualTo(ServiceType.TIRE);
    }

    @Test
    @DisplayName("비용을 처음 채울 때만 지금 통화로 바뀌고, 있던 비용을 고치거나 지우면 통화는 그대로")
    void changeCostCurrency() {
        MaintenanceRecord empty = new MaintenanceRecord(null, ServiceType.TIRE, null, null, null, "KRW", null,
                LocalDate.of(2026, 3, 1));
        empty.changeCost(null, "USD");
        assertThat(empty.getCurrency()).isEqualTo("KRW");
        empty.changeCost(5000, "USD");
        assertThat(empty.getCurrency()).isEqualTo("USD");
        assertThat(empty.getCost()).isEqualTo(5000);

        empty.changeCost(6000, "JPY");
        assertThat(empty.getCurrency()).isEqualTo("USD");
        empty.changeCost(null, "JPY");
        assertThat(empty.getCurrency()).isEqualTo("USD");
        assertThat(empty.getCost()).isNull();
    }

    @Test
    @DisplayName("이름을 설명 앞에 붙이되 칸 길이를 넘으면 설명만 남긴다 — 경계는 딱 맞으면 붙임")
    void describedWithLength() {
        assertThat(MaintenanceRecord.describedWith("블랙박스", null)).isEqualTo("블랙박스");
        assertThat(MaintenanceRecord.describedWith("블랙박스", "메모")).isEqualTo("블랙박스 · 메모");

        int room = MaintenanceRecord.DESCRIPTION_LENGTH - "이름".length() - 3;
        String fits = "가".repeat(room);
        assertThat(MaintenanceRecord.describedWith("이름", fits)).isEqualTo("이름 · " + fits);
        String tooLong = "가".repeat(room + 1);
        assertThat(MaintenanceRecord.describedWith("이름", tooLong)).isEqualTo(tooLong);
    }
}
