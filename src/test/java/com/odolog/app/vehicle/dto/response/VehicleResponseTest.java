package com.odolog.app.vehicle.dto.response;

import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.domain.Vehicle;
import com.odolog.app.vehicle.domain.VehicleColor;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;

/** 주인·공유받은 사람에 따라 달라지는 칸 */
class VehicleResponseTest {

    private Vehicle vehicleOf(long ownerId) {
        User owner = new User("owner@odolog.com", "hash", "주인");
        ReflectionTestUtils.setField(owner, "id", ownerId);
        return new Vehicle(owner, "12가3456", "현대", "아반떼", 2023);
    }

    @Test
    @DisplayName("주인이 보면 OWNER 이고 주인 닉네임은 없다. 공유받은 사람이 보면 MEMBER 와 주인 닉네임")
    void roleAndOwnerNickname() {
        Vehicle vehicle = vehicleOf(1L);

        VehicleResponse mine = VehicleResponse.of(vehicle, 1L);
        assertThat(mine.role()).isEqualTo(VehicleResponse.OWNER);
        assertThat(mine.ownerNickname()).isNull();
        assertThat(mine.overdueServiceCount()).isNull();

        VehicleResponse shared = VehicleResponse.of(vehicle, 2L, 3, 1);
        assertThat(shared.role()).isEqualTo(VehicleResponse.MEMBER);
        assertThat(shared.ownerNickname()).isEqualTo("주인");
        assertThat(shared.overdueServiceCount()).isEqualTo(3);
        assertThat(shared.dueSoonServiceCount()).isEqualTo(1);
        // 기록 금액의 통화는 보는 사람이 아니라 주인 것
        assertThat(shared.currency()).isEqualTo(vehicle.getOwner().getCurrency());
    }

    @Test
    @DisplayName("색은 이름으로, 고르지 않았으면 null. 동력은 기본 연료")
    void colorAndPowertrain() {
        Vehicle vehicle = vehicleOf(1L);
        assertThat(VehicleResponse.of(vehicle, 1L).color()).isNull();
        assertThat(VehicleResponse.of(vehicle, 1L).powertrain()).isEqualTo("COMBUSTION");

        assertThat(VehicleResponse.of(vehicle, 1L).bodyType()).isNull();
        vehicle.changeBodyType(com.odolog.app.vehicle.domain.BodyType.SUV);
        assertThat(VehicleResponse.of(vehicle, 1L).bodyType()).isEqualTo("SUV");
        vehicle.changeColor(VehicleColor.RED);
        assertThat(VehicleResponse.of(vehicle, 1L).color()).isEqualTo("RED");
        assertThat(VehicleResponse.of(vehicle, 1L).customColor()).isNull();
        vehicle.changeCustomColor("#1F8A8C");
        assertThat(VehicleResponse.of(vehicle, 1L).customColor()).isEqualTo("#1F8A8C");
        assertThat(VehicleResponse.of(vehicle, 1L).color()).isNull();
    }
}
