package com.odolog.app.garage;

import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.response.NextServiceResponse;
import com.odolog.app.user.UserToday;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleService;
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
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NextServiceQueryServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 10, 1);

    @Mock
    private VehicleService vehicleService;

    @Mock
    private MaintenanceRecordRepository maintenanceRecordRepository;

    @Mock
    private ServiceIntervalRepository serviceIntervalRepository;

    @Mock
    private FuelRecordRepository fuelRecordRepository;

    @Mock
    private UserToday userToday;

    @InjectMocks
    private NextServiceQueryService nextServiceQueryService;

    @BeforeEach
    void today() {
        lenient().when(userToday.of(1L)).thenReturn(TODAY);
    }

    private Vehicle createVehicle(Long id) {
        User owner = new User("me@odolog.com", "encoded", "나");
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", id);
        return vehicle;
    }

    private MaintenanceRecord record(Long id, Vehicle vehicle, ServiceType type,
                                     int odometer, LocalDate date) {
        MaintenanceRecord record = new MaintenanceRecord(vehicle, type, null, 0, "KRW", odometer, date);
        ReflectionTestUtils.setField(record, "id", id);
        ReflectionTestUtils.setField(record, "publicId", "R" + id);
        return record;
    }

    private FuelRecord fuel(Vehicle vehicle, int odometer, LocalDate date) {
        return new FuelRecord(vehicle, date, odometer, new BigDecimal("40"), null, "KRW", null);
    }

    @Test
    @DisplayName("주유 기록까지 써서 주행거리 기준의 예상 날짜를 낸다")
    void estimatesWithFuelRecords() {
        Vehicle vehicle = createVehicle(10L);
        vehicle.updateOdometer(21000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        // 정비 하나로는 두 점이 안 됨. 주유 둘이 하루 50km 를 만듦
        when(maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(10L))
                .thenReturn(List.of(record(1L, vehicle, ServiceType.TIMING_BELT, 20000, TODAY.minusDays(20))));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(
                fuel(vehicle, 18000, TODAY.minusDays(60)),
                fuel(vehicle, 21000, TODAY)));

        NextServiceResponse response = nextServiceQueryService.calculateAll(1L, "V10").get(0);

        // 타이밍 벨트 100,000km 주기 → 120,000km. 남은 99,000km ÷ 50 = 1,980일
        assertThat(response.estimatedServiceDate()).isEqualTo(TODAY.plusDays(1980));
    }

    @Test
    @DisplayName("기록이 한 점뿐이면 예상 날짜를 말하지 않는다")
    void noEstimateWithoutPace() {
        Vehicle vehicle = createVehicle(10L);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(10L))
                .thenReturn(List.of(record(1L, vehicle, ServiceType.TIMING_BELT, 20000, TODAY.minusDays(20))));

        assertThat(nextServiceQueryService.calculateAll(1L, "V10").get(0).estimatedServiceDate()).isNull();
    }

    @Test
    @DisplayName("전체 조회는 이력이 있는 종류만, 종류별 최신 1건으로 돌려준다")
    void calculateAllNextServices() {
        Vehicle vehicle = createVehicle(10L);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        // 정렬된 목록이라 같은 종류는 앞이 최신
        when(maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(10L))
                .thenReturn(List.of(
                        record(3L, vehicle, ServiceType.ENGINE_OIL, 20000, LocalDate.of(2026, 9, 1)),
                        record(2L, vehicle, ServiceType.TRANSMISSION_FLUID, 15000, LocalDate.of(2026, 6, 1)),
                        record(1L, vehicle, ServiceType.ENGINE_OIL, 10000, LocalDate.of(2026, 1, 1))));

        List<NextServiceResponse> responses =
                nextServiceQueryService.calculateAll(1L, "V10");

        // 15종 중 이력 있는 2종만
        assertThat(responses).hasSize(2);
        // enum 선언 순서. ENGINE_OIL 이 TRANSMISSION_FLUID 보다 앞
        assertThat(responses).extracting(NextServiceResponse::type)
                .containsExactly(ServiceType.ENGINE_OIL, ServiceType.TRANSMISSION_FLUID);
        // 나중 것(20000) 선택. 10000 이면 정렬 전제 붕괴
        assertThat(responses.get(0).lastServiceOdometer()).isEqualTo(20000);
        assertThat(responses.get(0).nextServiceOdometer()).isEqualTo(25000);
    }

    @Test
    @DisplayName("이력이 하나도 없으면 전체 조회 결과가 빈 목록이다")
    void calculateAllNextServicesEmpty() {
        Vehicle vehicle = createVehicle(10L);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(10L))
                .thenReturn(List.of());

        assertThat(nextServiceQueryService.calculateAll(1L, "V10")).isEmpty();
    }

    /** 종류 하나짜리 목록 헬퍼 */
    private NextServiceResponse onlyType(Vehicle vehicle, MaintenanceRecord record) {
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(10L))
                .thenReturn(List.of(record));

        List<NextServiceResponse> responses =
                nextServiceQueryService.calculateAll(1L, "V10");
        assertThat(responses).hasSize(1);
        return responses.get(0);
    }

    @Test
    @DisplayName("권장 주기가 있으면 주행거리·날짜 두 기준이 모두 계산된다")
    void nextServiceBothCriteria() {
        Vehicle vehicle = createVehicle(10L);
        NextServiceResponse response = onlyType(vehicle,
                record(1L, vehicle, ServiceType.ENGINE_OIL, 40000, LocalDate.of(2026, 1, 15)));

        // ENGINE_OIL = 5,000km / 6개월
        assertThat(response.nextServiceOdometer()).isEqualTo(45000);
        assertThat(response.nextServiceDate()).isEqualTo(LocalDate.of(2026, 7, 15));
    }

    @Test
    @DisplayName("OTHER 는 권장 주기가 없어 둘 다 계산되지 않는다")
    void nextServiceForOther() {
        Vehicle vehicle = createVehicle(10L);
        NextServiceResponse response = onlyType(vehicle,
                record(1L, vehicle, ServiceType.OTHER, 40000, LocalDate.of(2026, 1, 15)));

        assertThat(response.nextServiceOdometer()).isNull();
        assertThat(response.nextServiceDate()).isNull();
    }

    @Test
    @DisplayName("주기가 개월만 있는 종류(와이퍼)는 날짜만 계산된다")
    void nextServiceWithMonthsOnly() {
        Vehicle vehicle = createVehicle(10L);
        NextServiceResponse response = onlyType(vehicle,
                record(1L, vehicle, ServiceType.WIPER, 30000, LocalDate.of(2026, 3, 10)));

        assertThat(response.nextServiceOdometer()).isNull();
        assertThat(response.nextServiceDate()).isEqualTo(LocalDate.of(2027, 3, 10));
    }

    @Test
    @DisplayName("주기가 주행거리만 있는 종류(타이밍 벨트)는 거리만 계산된다")
    void nextServiceWithKmOnly() {
        Vehicle vehicle = createVehicle(10L);
        NextServiceResponse response = onlyType(vehicle,
                record(1L, vehicle, ServiceType.TIMING_BELT, 90000, LocalDate.of(2026, 3, 10)));

        assertThat(response.nextServiceOdometer()).isEqualTo(190000);
        assertThat(response.nextServiceDate()).isNull();
    }

    @Test
    @DisplayName("말일 보정 — 8/31 에 6개월을 더하면 다음 해 2/28 이다")
    void nextServiceHandlesMonthEnd() {
        Vehicle vehicle = createVehicle(10L);
        NextServiceResponse response = onlyType(vehicle,
                record(1L, vehicle, ServiceType.ENGINE_OIL, 10000, LocalDate.of(2026, 8, 31)));

        // plusMonths 사용. 없는 날(2/31)은 그 달 말일로
        assertThat(response.nextServiceDate()).isEqualTo(LocalDate.of(2027, 2, 28));
    }

    @Test
    @DisplayName("하루 평균의 점은 주행거리를 적은 정비와 모든 주유 — 주행거리 없는 정비는 뺀다")
    void readingsSkipUnknownOdometer() {
        Vehicle vehicle = new Vehicle(new User("me@odolog.com", "hash", "나"), "12가3456", "현대", "아반떼", 2023);
        MaintenanceRecord known = new MaintenanceRecord(vehicle, ServiceType.TIRE, null, null, "KRW", 12000,
                LocalDate.of(2026, 9, 1));
        MaintenanceRecord unknown = new MaintenanceRecord(vehicle, ServiceType.TIRE, null, null, "KRW", null,
                LocalDate.of(2026, 9, 2));
        FuelRecord fuel = new FuelRecord(vehicle, LocalDate.of(2026, 9, 3), 12500, null, null, "KRW", null);

        assertThat(NextServiceQueryService.readings(List.of(known, unknown), List.of(fuel)))
                .containsExactly(new com.odolog.app.vehicle.domain.DrivingPace.Reading(LocalDate.of(2026, 9, 1), 12000),
                        new com.odolog.app.vehicle.domain.DrivingPace.Reading(LocalDate.of(2026, 9, 3), 12500));
        assertThat(NextServiceQueryService.readings(List.of(), List.of())).isEmpty();
    }
}
