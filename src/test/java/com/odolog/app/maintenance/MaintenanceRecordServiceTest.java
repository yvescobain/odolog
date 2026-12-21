package com.odolog.app.maintenance;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceInterval;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.request.MaintenanceRecordRegisterRequest;
import com.odolog.app.maintenance.dto.request.MaintenanceRecordUpdateRequest;
import com.odolog.app.user.UserToday;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MaintenanceRecordServiceTest {

    @Mock
    private MaintenanceRecordRepository maintenanceRecordRepository;

    @Mock
    private ServiceIntervalRepository serviceIntervalRepository;

    @Mock
    private VehicleService vehicleService;

    @Mock
    private CustomServiceTypeService customServiceTypeService;

    @Mock
    private UserToday userToday;

    @InjectMocks
    private MaintenanceRecordService maintenanceRecordService;

    private Vehicle createVehicle(Long id) {
        // 등록 시 소유자의 통화를 읽으므로 소유자 필요
        User owner = new User("me@odolog.com", "encoded", "나");
        // 만든 종류는 차 주인의 것으로 찾으므로 요청자와 같은 id
        ReflectionTestUtils.setField(owner, "id", 1L);
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", id);
        return vehicle;
    }

    @Test
    @DisplayName("사용자 기준 미래 날짜면 저장하지 않는다")
    void registerRejectsFutureDate() {
        LocalDate tomorrow = LocalDate.of(2026, 9, 30);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(createVehicle(10L));
        doThrow(new InvalidRequestException(ErrorCode.FUTURE_DATE, "serviceDate: 오늘 이후 날짜는 입력할 수 없습니다."))
                .when(userToday).rejectOutOfRange(1L, tomorrow, "serviceDate");

        assertThatThrownBy(() -> maintenanceRecordService.register(1L, "V10",
                new MaintenanceRecordRegisterRequest(ServiceType.ENGINE_OIL, null, 50000, 40000, tomorrow)))
                .isInstanceOf(InvalidRequestException.class);
        verify(maintenanceRecordRepository, never()).save(any());
    }

    @Test
    @DisplayName("수정으로 미래 날짜를 넣어도 저장하지 않는다 — 등록과 같은 날짜 범위")
    void updateRejectsFutureDate() {
        LocalDate tomorrow = LocalDate.of(2026, 9, 30);
        Vehicle vehicle = createVehicle(10L);
        MaintenanceRecord record = new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, null,
                50000, "KRW", 40000, LocalDate.of(2026, 1, 1));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(record));
        doThrow(new InvalidRequestException(ErrorCode.FUTURE_DATE, "serviceDate: 오늘 이후 날짜는 입력할 수 없습니다."))
                .when(userToday).rejectOutOfRange(1L, tomorrow, "serviceDate");

        assertThatThrownBy(() -> maintenanceRecordService.update(1L, "V10", "R1",
                new MaintenanceRecordUpdateRequest(null, null, null, null, tomorrow, null, null)))
                .isInstanceOf(InvalidRequestException.class);
        assertThat(record.getServiceDate()).isEqualTo(LocalDate.of(2026, 1, 1));
    }

    @Test
    @DisplayName("기록의 통화는 등록 시점 소유자의 통화")
    void registerTakesOwnerCurrency() {
        Vehicle vehicle = createVehicle(10L);
        vehicle.getOwner().changeCurrency("USD");
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.save(any(MaintenanceRecord.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        MaintenanceRecord saved = maintenanceRecordService.register(1L, "V10",
                new MaintenanceRecordRegisterRequest(ServiceType.ENGINE_OIL, null, 4567, 40000,
                        LocalDate.of(2026, 1, 1)));

        // 4567 = $45.67. 금액은 그대로, 뜻은 통화가 정함
        assertThat(saved.getCost()).isEqualTo(4567);
        assertThat(saved.getCurrency()).isEqualTo("USD");
    }

    @Test
    @DisplayName("정비 이력 등록 성공")
    void registerSuccess() {
        Vehicle vehicle = createVehicle(10L);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.save(any(MaintenanceRecord.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        MaintenanceRecordRegisterRequest request = new MaintenanceRecordRegisterRequest(
                ServiceType.ENGINE_OIL, "정기 교체", 50000, 40000, LocalDate.of(2026, 1, 1));

        MaintenanceRecord saved = maintenanceRecordService.register(1L, "V10", request);

        assertThat(saved.getVehicle()).isEqualTo(vehicle);
        assertThat(saved.getType()).isEqualTo(ServiceType.ENGINE_OIL);
    }

    @Test
    @DisplayName("수정 요청에 보낸 필드만 반영된다")
    void updatePartialFields() {
        Vehicle vehicle = createVehicle(10L);
        MaintenanceRecord record = new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, "기존 메모",
                50000, "KRW", 40000, LocalDate.of(2026, 1, 1));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R100", 10L)).thenReturn(Optional.of(record));

        MaintenanceRecordUpdateRequest request = new MaintenanceRecordUpdateRequest(
                null, "수정된 메모", null, null, null, null, null);

        MaintenanceRecord updated = maintenanceRecordService.update(1L, "V10", "R100", request);

        assertThat(updated.getDescription()).isEqualTo("수정된 메모");
        assertThat(updated.getCost()).isEqualTo(50000);
        assertThat(updated.getType()).isEqualTo(ServiceType.ENGINE_OIL);
    }

    @Test
    @DisplayName("비어 있던 비용을 처음 채우면 지금 통화로, 있던 비용을 고치면 기록의 통화 그대로")
    void firstCostTakesCurrentCurrency() {
        Vehicle vehicle = createVehicle(10L);
        MaintenanceRecord noCost = new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, null,
                null, "KRW", null, LocalDate.of(2026, 1, 1));
        MaintenanceRecord priced = new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, null,
                50000, "KRW", null, LocalDate.of(2026, 1, 1));
        // 기록을 넣은 뒤 통화를 바꿈
        vehicle.getOwner().changeCurrency("USD");
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(noCost));
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R2", 10L)).thenReturn(Optional.of(priced));

        maintenanceRecordService.update(1L, "V10", "R1",
                new MaintenanceRecordUpdateRequest(null, null, 5000, null, null, null, null));
        maintenanceRecordService.update(1L, "V10", "R2",
                new MaintenanceRecordUpdateRequest(null, null, 60000, null, null, null, null));

        // 지킬 옛 금액이 없으면 지금 통화. 옛 금액이 있으면 그 통화의 값을 고친 것
        assertThat(noCost.getCurrency()).isEqualTo("USD");
        assertThat(priced.getCurrency()).isEqualTo("KRW");
    }

    @Test
    @DisplayName("다른 차량 소속의 정비 이력 id로 접근하면 ResourceNotFoundException")
    void updateRecordNotBelongingToVehicle() {
        Vehicle vehicle = createVehicle(10L);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R999", 10L)).thenReturn(Optional.empty());

        MaintenanceRecordUpdateRequest request = new MaintenanceRecordUpdateRequest(
                null, "수정된 메모", null, null, null, null, null);

        assertThatThrownBy(() -> maintenanceRecordService.update(1L, "V10", "R999", request))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    private MaintenanceRecord record(Long id, Vehicle vehicle, ServiceType type,
                                     int odometer, LocalDate date) {
        MaintenanceRecord record = new MaintenanceRecord(vehicle, type, null, 0, "KRW", odometer, date);
        ReflectionTestUtils.setField(record, "id", id);
        // 단언용 공개 id 고정
        ReflectionTestUtils.setField(record, "publicId", "R" + id);
        return record;
    }

    @Test
    @DisplayName("정비 이력의 주행거리가 더 크면 차량 주행거리도 따라 올라간다")
    void registerLiftsVehicleOdometer() {
        Vehicle vehicle = createVehicle(10L);
        vehicle.updateOdometer(30000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.save(any(MaintenanceRecord.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        maintenanceRecordService.register(1L, "V10", new MaintenanceRecordRegisterRequest(
                ServiceType.ENGINE_OIL, null, 80000, 50000, LocalDate.of(2026, 9, 1)));

        // 주행거리 갱신 재입력 불필요
        assertThat(vehicle.getOdometer()).isEqualTo(50000);
    }

    @Test
    @DisplayName("과거 정비를 뒤늦게 입력해도 차량 주행거리는 내려가지 않는다")
    void registerDoesNotLowerVehicleOdometer() {
        Vehicle vehicle = createVehicle(10L);
        vehicle.updateOdometer(50000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.save(any(MaintenanceRecord.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        // 작은 값은 무시. 과거 기록 입력 허용
        maintenanceRecordService.register(1L, "V10", new MaintenanceRecordRegisterRequest(
                ServiceType.ENGINE_OIL, null, 80000, 20000, LocalDate.of(2026, 1, 1)));

        assertThat(vehicle.getOdometer()).isEqualTo(50000);
    }

    @Test
    @DisplayName("정비 이력을 수정해 주행거리를 올리면 차량 주행거리도 따라 올라간다")
    void updateLiftsVehicleOdometer() {
        Vehicle vehicle = createVehicle(10L);
        vehicle.updateOdometer(30000);
        MaintenanceRecord existing = record(100L, vehicle, ServiceType.ENGINE_OIL, 30000,
                LocalDate.of(2026, 9, 1));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R100", 10L))
                .thenReturn(Optional.of(existing));

        // 자릿수 오타 정정
        maintenanceRecordService.update(1L, "V10", "R100", new MaintenanceRecordUpdateRequest(
                null, null, null, 60000, null, null, null));

        assertThat(existing.getServiceOdometer()).isEqualTo(60000);
        assertThat(vehicle.getOdometer()).isEqualTo(60000);
    }

    @Test
    @DisplayName("비용·주행거리를 모르면 비운 채 저장하고, 차량 주행거리는 건드리지 않는다")
    void registerWithUnknownCostAndOdometer() {
        // 타던 차를 등록하며 "석 달 전에 오일 갈았다" 만 기억하는 경우
        Vehicle vehicle = createVehicle(10L);
        vehicle.updateOdometer(85000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.save(any(MaintenanceRecord.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        MaintenanceRecord saved = maintenanceRecordService.register(1L, "V10", new MaintenanceRecordRegisterRequest(
                ServiceType.ENGINE_OIL, null, null, null, LocalDate.of(2026, 6, 1)));

        // 0 으로 채우지 않음. 0원·0km 는 다른 사실
        assertThat(saved.getCost()).isNull();
        assertThat(saved.getServiceOdometer()).isNull();
        assertThat(saved.costOrZero()).isZero();
        assertThat(vehicle.getOdometer()).isEqualTo(85000);
    }

    @Test
    @DisplayName("수정에서 clear 플래그로 비용·주행거리를 비운다 — null 하나로는 '유지' 와 구분 못 함")
    void updateClearsCostAndOdometer() {
        Vehicle vehicle = createVehicle(10L);
        MaintenanceRecord existing = record(100L, vehicle, ServiceType.ENGINE_OIL, 30000,
                LocalDate.of(2026, 9, 1));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R100", 10L))
                .thenReturn(Optional.of(existing));

        maintenanceRecordService.update(1L, "V10", "R100", new MaintenanceRecordUpdateRequest(
                null, null, null, null, null, true, true));

        assertThat(existing.getCost()).isNull();
        assertThat(existing.getServiceOdometer()).isNull();
    }

    @Test
    @DisplayName("주기 변경: 설정이 없던 종류에 값을 보내면 새로 만든다")
    void changeIntervalCreatesWhenAbsent() {
        Vehicle vehicle = createVehicle(10L);
        when(vehicleService.findOwnedVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(serviceIntervalRepository.findByVehicleIdAndType(10L, ServiceType.ENGINE_OIL)).thenReturn(Optional.empty());

        maintenanceRecordService.changeInterval(1L, "V10", ServiceType.ENGINE_OIL, 10000, null);

        ArgumentCaptor<ServiceInterval> saved = ArgumentCaptor.forClass(ServiceInterval.class);
        verify(serviceIntervalRepository).save(saved.capture());
        assertThat(saved.getValue().getIntervalKm()).isEqualTo(10000);
        assertThat(saved.getValue().getIntervalMonths()).isNull();
    }

    @Test
    @DisplayName("주기 변경: 설정이 없던 종류에 둘 다 비워 보내면 아무것도 만들지 않는다")
    void changeIntervalIgnoresEmptyWhenAbsent() {
        Vehicle vehicle = createVehicle(10L);
        when(vehicleService.findOwnedVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(serviceIntervalRepository.findByVehicleIdAndType(10L, ServiceType.ENGINE_OIL)).thenReturn(Optional.empty());

        maintenanceRecordService.changeInterval(1L, "V10", ServiceType.ENGINE_OIL, null, null);

        verify(serviceIntervalRepository, never()).save(any());
    }

    @Test
    @DisplayName("주기 변경: 있던 설정은 바꾸고, 둘 다 비우면 지워 기본값으로 돌아간다")
    void changeIntervalUpdatesOrDeletesExisting() {
        Vehicle vehicle = createVehicle(10L);
        ServiceInterval existing = new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 10000, 12);
        when(vehicleService.findOwnedVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(serviceIntervalRepository.findByVehicleIdAndType(10L, ServiceType.ENGINE_OIL)).thenReturn(Optional.of(existing));

        maintenanceRecordService.changeInterval(1L, "V10", ServiceType.ENGINE_OIL, 8000, null);
        assertThat(existing.getIntervalKm()).isEqualTo(8000);
        assertThat(existing.getIntervalMonths()).isNull();
        verify(serviceIntervalRepository, never()).delete(any());

        maintenanceRecordService.changeInterval(1L, "V10", ServiceType.ENGINE_OIL, null, null);
        verify(serviceIntervalRepository).delete(existing);
        verify(serviceIntervalRepository, never()).save(any());
    }

    @Test
    @DisplayName("목록은 허용 목록 밖의 정렬을 400 으로 거절한다 — 연관을 타고 들어가는 정렬 차단")
    void listRejectsUnknownSort() {
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(createVehicle(10L));

        assertThatThrownBy(() -> maintenanceRecordService.findByVehicle(1L, "V10", null, null,
                PageRequest.of(0, 10, Sort.by("vehicle.owner.password"))))
                .isInstanceOf(InvalidRequestException.class);
        verify(maintenanceRecordRepository, never()).findByVehicleId(any(), any());
    }

    @Test
    @DisplayName("만든 종류는 기타(OTHER)로만 적는다 — 다른 종류와 함께 오면 400")
    void customTypeRequiresOther() {
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(createVehicle(10L));

        assertThatThrownBy(() -> maintenanceRecordService.register(1L, "V10", new MaintenanceRecordRegisterRequest(
                ServiceType.TIRE, "TYPE00000001", null, null, null, LocalDate.of(2026, 6, 1))))
                .isInstanceOf(InvalidRequestException.class)
                .satisfies(e -> assertThat(((InvalidRequestException) e).getField()).isEqualTo("customTypeId"));
        verify(maintenanceRecordRepository, never()).save(any());
    }

    @Test
    @DisplayName("만든 종류로 등록하면 그 종류를 가리키고, 종류만 바꿔 보내면 만든 종류를 뗀다")
    void registerAndDetachCustomType() {
        Vehicle vehicle = createVehicle(10L);
        CustomServiceType dashcam = new CustomServiceType(vehicle.getOwner(), "블랙박스 점검", null, 12);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(customServiceTypeService.findForRecord(1L, "TYPE00000001")).thenReturn(dashcam);
        when(maintenanceRecordRepository.save(any(MaintenanceRecord.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        MaintenanceRecord saved = maintenanceRecordService.register(1L, "V10", new MaintenanceRecordRegisterRequest(
                ServiceType.OTHER, "TYPE00000001", null, null, null, LocalDate.of(2026, 6, 1)));
        assertThat(saved.getCustomType()).isSameAs(dashcam);

        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R100", 10L)).thenReturn(Optional.of(saved));
        maintenanceRecordService.update(1L, "V10", "R100", new MaintenanceRecordUpdateRequest(
                ServiceType.WIPER, null, null, null, null, null, null));
        assertThat(saved.getCustomType()).isNull();
        assertThat(saved.getType()).isEqualTo(ServiceType.WIPER);
    }

    @Test
    @DisplayName("수정에서 만든 종류만 보내고 종류(type)를 빠뜨리면 400 — 둘은 한 짝")
    void updateCustomTypeNeedsType() {
        Vehicle vehicle = createVehicle(10L);
        MaintenanceRecord record = new MaintenanceRecord(vehicle, ServiceType.OTHER, null, null, "KRW", null,
                LocalDate.of(2026, 6, 1));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R100", 10L)).thenReturn(Optional.of(record));

        assertThatThrownBy(() -> maintenanceRecordService.update(1L, "V10", "R100", new MaintenanceRecordUpdateRequest(
                null, "TYPE00000001", null, null, null, null, null, null)))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    @DisplayName("목록은 거르는 값이 없으면 전체, 종류만 있으면 그 종류로 묻는다")
    void listByTypeOrAll() {
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(createVehicle(10L));
        Page<MaintenanceRecord> empty = new PageImpl<>(List.of());
        when(maintenanceRecordRepository.findByVehicleId(eq(10L), any())).thenReturn(empty);
        when(maintenanceRecordRepository.findByVehicleIdAndType(eq(10L), eq(ServiceType.TIRE), any())).thenReturn(empty);

        assertThat(maintenanceRecordService.findByVehicle(1L, "V10", null, null, PageRequest.of(0, 20))).isSameAs(empty);
        assertThat(maintenanceRecordService.findByVehicle(1L, "V10", ServiceType.TIRE, null, PageRequest.of(0, 20)))
                .isSameAs(empty);
        verify(maintenanceRecordRepository, never()).findByVehicleIdAndCustomType_PublicId(any(), any(), any());
    }

    @Test
    @DisplayName("만든 종류 id 가 있으면 종류보다 우선해 그 종류로만 묻는다")
    void listByCustomTypeWins() {
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(createVehicle(10L));
        when(maintenanceRecordRepository.findByVehicleIdAndCustomType_PublicId(eq(10L), eq("TYPE00000001"), any()))
                .thenReturn(new PageImpl<>(List.of()));

        maintenanceRecordService.findByVehicle(1L, "V10", ServiceType.TIRE, "TYPE00000001", PageRequest.of(0, 20));

        verify(maintenanceRecordRepository, never()).findByVehicleIdAndType(any(), any(), any());
        verify(maintenanceRecordRepository, never()).findByVehicleId(any(), any());
    }

    @Test
    @DisplayName("허용된 정렬은 같은 방향의 id 를 보조 키로 붙여 넘긴다 — 동점 행이 쪽 사이에서 겹치지 않게")
    void listAddsIdTiebreaker() {
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(createVehicle(10L));
        when(maintenanceRecordRepository.findByVehicleId(eq(10L), any())).thenReturn(new PageImpl<>(List.of()));

        maintenanceRecordService.findByVehicle(1L, "V10", null, null,
                PageRequest.of(0, 20, Sort.by(Sort.Direction.ASC, "cost")));

        ArgumentCaptor<Pageable> passed = ArgumentCaptor.forClass(Pageable.class);
        verify(maintenanceRecordRepository).findByVehicleId(eq(10L), passed.capture());
        assertThat(passed.getValue().getSort().getOrderFor("cost").getDirection()).isEqualTo(Sort.Direction.ASC);
        assertThat(passed.getValue().getSort().getOrderFor("id").getDirection()).isEqualTo(Sort.Direction.ASC);
    }

    @Test
    @DisplayName("쪽 번호 × 크기가 int 를 넘으면 조회 전에 400")
    void listRejectsOverflowingPage() {
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(createVehicle(10L));

        assertThatThrownBy(() -> maintenanceRecordService.findByVehicle(1L, "V10", null, null,
                PageRequest.of(Integer.MAX_VALUE, 100)))
                .isInstanceOf(InvalidRequestException.class);
        verify(maintenanceRecordRepository, never()).findByVehicleId(any(), any());
    }

    @Test
    @DisplayName("폼이 고를 만든 종류는 요청자가 아니라 차 주인의 것 — 공유받은 사람도 주인의 종류로 적는다")
    void serviceTypesAreOwners() {
        Vehicle vehicle = createVehicle(10L);
        ReflectionTestUtils.setField(vehicle.getOwner(), "id", 7L);
        CustomServiceType dashcam = new CustomServiceType(vehicle.getOwner(), "블랙박스 점검", null, 12);
        when(vehicleService.findAccessibleVehicle(2L, "V10")).thenReturn(vehicle);
        when(customServiceTypeService.findMine(7L)).thenReturn(List.of(dashcam));

        assertThat(maintenanceRecordService.findServiceTypes(2L, "V10")).containsExactly(dashcam);
    }

    @Test
    @DisplayName("수정은 보낸 칸만 바꾼다 — 날짜·설명만 보내면 비용·주행거리는 그대로")
    void updateChangesOnlySentFields() {
        Vehicle vehicle = createVehicle(10L);
        MaintenanceRecord record = new MaintenanceRecord(vehicle, ServiceType.TIRE, "옛 메모", 50000, "KRW", 40000,
                LocalDate.of(2026, 6, 1));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R100", 10L)).thenReturn(Optional.of(record));

        maintenanceRecordService.update(1L, "V10", "R100", new MaintenanceRecordUpdateRequest(
                null, "  새 메모  ", null, null, LocalDate.of(2026, 7, 1), null, null));

        assertThat(record.getServiceDate()).isEqualTo(LocalDate.of(2026, 7, 1));
        assertThat(record.getDescription()).isEqualTo("새 메모");
        assertThat(record.getCost()).isEqualTo(50000);
        assertThat(record.getServiceOdometer()).isEqualTo(40000);
        assertThat(record.getType()).isEqualTo(ServiceType.TIRE);
    }

    @Test
    @DisplayName("비움 플래그가 값보다 우선한다 — 비용·주행거리를 같이 보내도 비운다")
    void clearWinsOverValue() {
        Vehicle vehicle = createVehicle(10L);
        MaintenanceRecord record = new MaintenanceRecord(vehicle, ServiceType.TIRE, null, 50000, "KRW", 40000,
                LocalDate.of(2026, 6, 1));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R100", 10L)).thenReturn(Optional.of(record));

        maintenanceRecordService.update(1L, "V10", "R100", new MaintenanceRecordUpdateRequest(
                null, null, 70000, 45000, null, true, true));

        assertThat(record.getCost()).isNull();
        assertThat(record.getServiceOdometer()).isNull();
    }

    @Test
    @DisplayName("수정의 주행거리를 차량 값보다 작게 고치면 기록만 바뀌고 차량은 그대로 — 올리기만 따라간다")
    void updateWithLowerOdometerKeepsVehicle() {
        Vehicle vehicle = createVehicle(10L);
        vehicle.updateOdometer(40000);
        MaintenanceRecord record = new MaintenanceRecord(vehicle, ServiceType.TIRE, null, null, "KRW", 30000,
                LocalDate.of(2026, 6, 1));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R100", 10L)).thenReturn(Optional.of(record));

        maintenanceRecordService.update(1L, "V10", "R100", new MaintenanceRecordUpdateRequest(
                null, null, null, 45000, null, null, null));
        assertThat(vehicle.getOdometer()).isEqualTo(45000);

        maintenanceRecordService.update(1L, "V10", "R100", new MaintenanceRecordUpdateRequest(
                null, null, null, 20000, null, null, null));
        assertThat(vehicle.getOdometer()).isEqualTo(45000);
        assertThat(record.getServiceOdometer()).isEqualTo(20000);
    }

    @Test
    @DisplayName("다른 차의 기록 id 로 수정하면 404")
    void updateOtherVehiclesRecordIsNotFound() {
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(createVehicle(10L));
        when(maintenanceRecordRepository.findByPublicIdAndVehicleId("R999", 10L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> maintenanceRecordService.update(1L, "V10", "R999", new MaintenanceRecordUpdateRequest(
                null, "x", null, null, null, null, null)))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("주기 변경: 설정이 없던 종류에 개월만 보내도 새로 만든다")
    void changeIntervalCreatesMonthsOnly() {
        Vehicle vehicle = createVehicle(10L);
        when(vehicleService.findOwnedVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(serviceIntervalRepository.findByVehicleIdAndType(10L, ServiceType.WIPER)).thenReturn(Optional.empty());

        maintenanceRecordService.changeInterval(1L, "V10", ServiceType.WIPER, null, 6);

        ArgumentCaptor<ServiceInterval> saved = ArgumentCaptor.forClass(ServiceInterval.class);
        verify(serviceIntervalRepository).save(saved.capture());
        assertThat(saved.getValue().getIntervalKm()).isNull();
        assertThat(saved.getValue().getIntervalMonths()).isEqualTo(6);
    }
}
