package com.odolog.app.account;

import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.maintenance.CustomServiceTypeRepository;
import com.odolog.app.renewal.RenewalRepository;
import com.odolog.app.account.dto.response.AccountExportResponse;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.user.UserService;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AccountExportServiceTest {

    @Mock
    private UserService userService;

    @Mock
    private VehicleRepository vehicleRepository;

    @Mock
    private MaintenanceRecordRepository maintenanceRecordRepository;

    @Mock
    private ServiceIntervalRepository serviceIntervalRepository;

    @Mock
    private FuelRecordRepository fuelRecordRepository;

    @Mock
    private ExpenseRepository expenseRepository;

    @Mock
    private RenewalRepository renewalRepository;

    @Mock
    private CustomServiceTypeRepository customServiceTypeRepository;

    @InjectMocks
    private AccountExportService accountExportService;

    /** 서울 2026-09-21 12:00 */
    private static final Instant NOW = Instant.parse("2026-09-21T03:00:00Z");

    private User owner;
    private Vehicle first;
    private Vehicle second;

    @BeforeEach
    void setUp() {
        owner = new User("me@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(owner, "id", 1L);

        first = new Vehicle(owner, "12가3456", "현대", "아반떼", 2020);
        first.updateOdometer(50_000);
        ReflectionTestUtils.setField(first, "id", 10L);

        second = new Vehicle(owner, "34나5678", "기아", "K5", 2022);
        second.updateOdometer(20_000);
        ReflectionTestUtils.setField(second, "id", 20L);
    }

    private MaintenanceRecord maintenance(Vehicle vehicle) {
        return new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, "엔진오일", 80_000, "KRW",
                45_000, LocalDate.of(2026, 7, 15));
    }

    private FuelRecord fuel(Vehicle vehicle) {
        return new FuelRecord(vehicle, LocalDate.of(2026, 8, 1), 48_000,
                new BigDecimal("32.45"), 60_000, "KRW", "메모");
    }

    @Test
    @DisplayName("이력을 각 차량 밑으로 나눠 담는다")
    void nestsRecordsUnderOwningVehicle() {
        // 기록은 차량 밑에 중첩
        when(userService.findById(1L)).thenReturn(owner);
        when(vehicleRepository.findAllByOwnerId(1L)).thenReturn(List.of(first, second));
        when(maintenanceRecordRepository.findByVehicle_Owner_IdOrderByServiceDateDescIdDesc(1L))
                .thenReturn(List.of(maintenance(first), maintenance(second), maintenance(second)));
        when(fuelRecordRepository.findByVehicle_Owner_IdOrderByOdometerAscIdAsc(1L))
                .thenReturn(List.of(fuel(first)));

        AccountExportResponse response = accountExportService.export(1L, NOW);

        assertThat(response.vehicles()).hasSize(2);
        assertThat(response.vehicles().get(0).plateNumber()).isEqualTo("12가3456");
        assertThat(response.vehicles().get(0).maintenanceRecords()).hasSize(1);
        assertThat(response.vehicles().get(0).fuelRecords()).hasSize(1);
        // 통화가 빠지면 복원 때 금액의 뜻을 모름
        assertThat(response.vehicles().get(0).maintenanceRecords().get(0).currency()).isEqualTo("KRW");
        assertThat(response.vehicles().get(0).fuelRecords().get(0).currency()).isEqualTo("KRW");
        assertThat(response.vehicles().get(1).maintenanceRecords()).hasSize(2);
        assertThat(response.vehicles().get(1).fuelRecords()).isEmpty();
    }

    @Test
    @DisplayName("비밀번호 해시는 담지 않는다")
    void neverExportsPasswordHash() {
        // 비밀번호 해시 제외
        when(userService.findById(1L)).thenReturn(owner);
        when(vehicleRepository.findAllByOwnerId(1L)).thenReturn(List.of());
        when(maintenanceRecordRepository.findByVehicle_Owner_IdOrderByServiceDateDescIdDesc(1L))
                .thenReturn(List.of());
        when(fuelRecordRepository.findByVehicle_Owner_IdOrderByOdometerAscIdAsc(1L))
                .thenReturn(List.of());

        AccountExportResponse response = accountExportService.export(1L, NOW);

        assertThat(response.user().email()).isEqualTo("me@odolog.com");
        assertThat(response.toString()).doesNotContain("encoded");
    }

    @Test
    @DisplayName("차량이 없어도 빈 목록으로 내려준다")
    void exportsEmptyAccount() {
        when(userService.findById(1L)).thenReturn(owner);
        when(vehicleRepository.findAllByOwnerId(1L)).thenReturn(List.of());
        when(maintenanceRecordRepository.findByVehicle_Owner_IdOrderByServiceDateDescIdDesc(1L))
                .thenReturn(List.of());
        when(fuelRecordRepository.findByVehicle_Owner_IdOrderByOdometerAscIdAsc(1L))
                .thenReturn(List.of());

        AccountExportResponse response = accountExportService.export(1L, NOW);

        assertThat(response.vehicles()).isEmpty();
        // 기본 시간대(서울) 기준 시각
        assertThat(response.exportedAt()).isEqualTo(OffsetDateTime.of(2026, 9, 21, 12, 0, 0, 0, ZoneOffset.ofHours(9)));
    }

    @Test
    @DisplayName("내보낸 시각은 서버가 아니라 사용자 시간대로 적는다")
    void exportedAtInUserTimeZone() {
        owner.changeTimeZone("America/Los_Angeles");
        when(userService.findById(1L)).thenReturn(owner);
        when(vehicleRepository.findAllByOwnerId(1L)).thenReturn(List.of());
        when(maintenanceRecordRepository.findByVehicle_Owner_IdOrderByServiceDateDescIdDesc(1L))
                .thenReturn(List.of());
        when(fuelRecordRepository.findByVehicle_Owner_IdOrderByOdometerAscIdAsc(1L))
                .thenReturn(List.of());

        // 서울 9/21 12:00 = 로스앤젤레스 9/20 20:00
        // 오프셋까지 실어 같은 파일 안의 다른 시각(서울로 저장된 createdAt)과 비교할 수 있게
        assertThat(accountExportService.export(1L, NOW).exportedAt())
                .isEqualTo(OffsetDateTime.of(2026, 9, 20, 20, 0, 0, 0, ZoneOffset.ofHours(-7)));
    }

    @Test
    @DisplayName("차체 색은 이름으로, 고르지 않은 차는 null. 동력도 이름으로 담는다")
    void exportsColorAndPowertrain() {
        first.changeColor(com.odolog.app.vehicle.domain.VehicleColor.BLUE);
        second.changePowertrain(com.odolog.app.vehicle.domain.Powertrain.ELECTRIC);
        when(userService.findById(1L)).thenReturn(owner);
        when(vehicleRepository.findAllByOwnerId(1L)).thenReturn(List.of(first, second));

        AccountExportResponse response = accountExportService.export(1L, NOW);

        assertThat(response.vehicles()).extracting(AccountExportResponse.VehicleData::color).containsExactly("BLUE", null);
        assertThat(response.vehicles()).extracting(AccountExportResponse.VehicleData::powertrain)
                .containsExactly("COMBUSTION", "ELECTRIC");
    }
}
