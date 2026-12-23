package com.odolog.app.fuel;

import com.odolog.app.common.exception.type.ApiException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.fuel.dto.request.FuelRecordRegisterRequest;
import com.odolog.app.fuel.dto.request.FuelRecordUpdateRequest;
import com.odolog.app.fuel.dto.response.FuelRecordResponse;
import com.odolog.app.fuel.dto.response.FuelSummaryResponse;
import com.odolog.app.user.UserToday;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.FuelType;
import com.odolog.app.vehicle.domain.Powertrain;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Sort;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FuelRecordServiceTest {

    @Mock
    private FuelRecordRepository fuelRecordRepository;

    @Mock
    private VehicleService vehicleService;

    @Mock
    private UserToday userToday;

    @InjectMocks
    private FuelRecordService fuelRecordService;

    private Vehicle vehicle(int odometer) {
        User owner = new User("owner@odolog.com", "encoded", "차주");
        ReflectionTestUtils.setField(owner, "id", 1L);
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2020);
        ReflectionTestUtils.setField(vehicle, "id", 10L);
        vehicle.updateOdometer(odometer);
        return vehicle;
    }

    private FuelRecord record(Long id, Vehicle vehicle, int odometer, String liters, int cost) {
        FuelRecord record = new FuelRecord(vehicle, LocalDate.of(2026, 9, 1), odometer,
                new BigDecimal(liters), cost, "KRW", null);
        ReflectionTestUtils.setField(record, "id", id);
        // 단언용 공개 id 고정
        ReflectionTestUtils.setField(record, "publicId", "R" + id);
        return record;
    }

    /** 주유량·금액 없는 기록 */
    private FuelRecord bare(Long id, Vehicle vehicle, int odometer) {
        FuelRecord record = new FuelRecord(vehicle, LocalDate.of(2026, 9, 1), odometer, null, null, "KRW", null);
        ReflectionTestUtils.setField(record, "id", id);
        // 단언용 공개 id 고정
        ReflectionTestUtils.setField(record, "publicId", "R" + id);
        return record;
    }

    @Test
    @DisplayName("사용자 기준 미래 날짜면 저장하지 않는다")
    void registerRejectsFutureDate() {
        LocalDate tomorrow = LocalDate.of(2026, 9, 30);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle(0));
        doThrow(new InvalidRequestException(ErrorCode.FUTURE_DATE, "fueledAt: 오늘 이후 날짜는 입력할 수 없습니다."))
                .when(userToday).rejectOutOfRange(1L, tomorrow, "fueledAt");

        assertThatThrownBy(() -> fuelRecordService.register(1L, "V10",
                new FuelRecordRegisterRequest(tomorrow, 10000, new BigDecimal("30.00"), 60000, null)))
                .isInstanceOf(InvalidRequestException.class);
        verify(fuelRecordRepository, never()).save(any());
    }

    @Test
    @DisplayName("수정으로 미래 날짜를 넣어도 저장하지 않는다 — 등록과 같은 날짜 범위")
    void updateRejectsFutureDate() {
        LocalDate tomorrow = LocalDate.of(2026, 9, 30);
        Vehicle vehicle = vehicle(10000);
        FuelRecord existing = record(1L, vehicle, 10000, "30.00", 60000);
        LocalDate before = existing.getFueledAt();
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(existing));
        doThrow(new InvalidRequestException(ErrorCode.FUTURE_DATE, "fueledAt: 오늘 이후 날짜는 입력할 수 없습니다."))
                .when(userToday).rejectOutOfRange(1L, tomorrow, "fueledAt");

        assertThatThrownBy(() -> fuelRecordService.update(1L, "V10", "R1",
                new FuelRecordUpdateRequest(tomorrow, null, null, null, null, null, null, null)))
                .isInstanceOf(InvalidRequestException.class);
        assertThat(existing.getFueledAt()).isEqualTo(before);
    }

    @Test
    @DisplayName("직전 기록이 없으면 연비와 주행거리가 null 이다")
    void firstRecordHasNoEfficiency() {
        Vehicle vehicle = vehicle(0);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.save(any(FuelRecord.class))).thenAnswer(i -> i.getArgument(0));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), anyInt(), any())).thenReturn(Optional.empty());

        FuelRecordResponse response = fuelRecordService.register(1L, "V10",
                new FuelRecordRegisterRequest(LocalDate.of(2026, 9, 1), 10000,
                        new BigDecimal("30.00"), 60000, null));

        assertThat(response.distance()).isNull();
        assertThat(response.efficiency()).isNull();
        // 단가는 직전과 무관. 60000 ÷ 30 = 2000
        assertThat(response.pricePerLiter()).isEqualTo(2000L);
    }

    @Test
    @DisplayName("연비는 직전 주유 이후 달린 거리를 이번 주유량으로 나눈 값이다")
    void efficiencyFromPrevious() {
        Vehicle vehicle = vehicle(10000);
        FuelRecord previous = record(1L, vehicle, 10000, "30.00", 60000);
        FuelRecord[] saved = new FuelRecord[1];
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.save(any(FuelRecord.class))).thenAnswer(i -> {
            saved[0] = i.getArgument(0);
            ReflectionTestUtils.setField(saved[0], "id", 2L);
            return saved[0];
        });
        when(fuelRecordRepository.findPrevious(eq(10L), any(), anyInt(), any())).thenReturn(Optional.of(previous));
        // 행 연비는 이력 전체로 낸 구간(평균과 같은 계산)
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L))
                .thenAnswer(i -> List.of(previous, saved[0]));

        FuelRecordResponse response = fuelRecordService.register(1L, "V10",
                new FuelRecordRegisterRequest(LocalDate.of(2026, 9, 10), 10500,
                        new BigDecimal("25.00"), 50000, null));

        assertThat(response.distance()).isEqualTo(500);
        assertThat(response.efficiency()).isEqualByComparingTo("20.00");
    }

    @Test
    @DisplayName("주유 기록의 주행거리가 더 크면 차량의 주행거리도 따라 올라간다")
    void registerUpdatesVehicleOdometer() {
        Vehicle vehicle = vehicle(9000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.save(any(FuelRecord.class))).thenAnswer(i -> i.getArgument(0));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), anyInt(), any())).thenReturn(Optional.empty());

        fuelRecordService.register(1L, "V10", new FuelRecordRegisterRequest(
                LocalDate.of(2026, 9, 1), 10000, new BigDecimal("30.00"), 60000, null));

        assertThat(vehicle.getOdometer()).isEqualTo(10000);
    }

    @Test
    @DisplayName("과거 주유를 뒤늦게 입력해도 차량의 주행거리는 내려가지 않는다")
    void registerDoesNotLowerVehicleOdometer() {
        Vehicle vehicle = vehicle(50000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.save(any(FuelRecord.class))).thenAnswer(i -> i.getArgument(0));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), anyInt(), any())).thenReturn(Optional.empty());

        fuelRecordService.register(1L, "V10", new FuelRecordRegisterRequest(
                LocalDate.of(2026, 1, 1), 10000, new BigDecimal("30.00"), 60000, null));

        assertThat(vehicle.getOdometer()).isEqualTo(50000);
    }

    @Test
    @DisplayName("목록의 마지막 행만 직전 기록을 따로 조회한다 — 행마다 조회하면 N+1")
    void listQueriesPreviousOnlyOnce() {
        Vehicle vehicle = vehicle(11000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);

        // 11000 → 10500 이 한 페이지. 10500 의 짝(10000)은 다음 페이지
        FuelRecord first = record(1L, vehicle, 10000, "30.00", 60000);
        List<FuelRecord> items = List.of(
                record(3L, vehicle, 11000, "25.00", 50000),
                record(2L, vehicle, 10500, "25.00", 50000));
        Pageable pageable = PageRequest.of(0, 2);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(items, pageable, 3));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), eq(10500), any())).thenReturn(Optional.of(first));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L))
                .thenReturn(List.of(first, items.get(1), items.get(0)));

        Page<FuelRecordResponse> page = fuelRecordService.findByVehicle(1L, "V10", pageable);

        // 첫 행은 페이지 안쪽 짝 (11000 - 10500) ÷ 25
        assertThat(page.getContent().get(0).efficiency()).isEqualByComparingTo("20.00");
        // 마지막 행은 페이지 밖 짝 (10500 - 10000) ÷ 25
        assertThat(page.getContent().get(1).efficiency()).isEqualByComparingTo("20.00");

        // 직전 조회 1번. 행마다면 N+1
        verify(fuelRecordRepository)
                .findPrevious(anyLong(), any(), anyInt(), any());
    }

    @Test
    @DisplayName("주유량·금액을 안 적은 기록은 연비도 단가도 0 이 아니라 null 이다")
    void bareRecordHasNoDerivedValues() {
        Vehicle vehicle = vehicle(11000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);

        Pageable pageable = PageRequest.of(0, 2);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(
                        bare(2L, vehicle, 10500),
                        record(1L, vehicle, 10000, "30.00", 60000)), pageable, 2));

        FuelRecordResponse bare = fuelRecordService.findByVehicle(1L, "V10", pageable).getContent().get(0);

        // 거리는 표시, 연비만 없음
        assertThat(bare.distance()).isEqualTo(500);
        // 0 이면 연비 0km/L 와 구분 불가
        assertThat(bare.efficiency()).isNull();
        assertThat(bare.pricePerLiter()).isNull();
        assertThat(bare.liters()).isNull();
        assertThat(bare.totalCost()).isNull();
    }

    @Test
    @DisplayName("메모를 비우면 빈 문자열이 아니라 null 로 저장한다")
    void blankMemoBecomesNull() {
        // 빈 문자열은 null
        Vehicle vehicle = vehicle(10000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.save(any(FuelRecord.class))).thenAnswer(call -> call.getArgument(0));

        fuelRecordService.register(1L, "V10", new FuelRecordRegisterRequest(
                LocalDate.of(2026, 9, 1), 10500, new BigDecimal("25.00"), 50000, "   "));

        ArgumentCaptor<FuelRecord> saved = ArgumentCaptor.forClass(FuelRecord.class);
        verify(fuelRecordRepository).save(saved.capture());
        assertThat(saved.getValue().getMemo()).isNull();
    }

    @Test
    @DisplayName("총 유류비가 20억을 넘어도 음수가 되지 않는다")
    void totalCostDoesNotOverflow() {
        // int 누적 시 40억 원이 음수로 넘침. long 합산 확인
        Vehicle vehicle = vehicle(11000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(
                record(1L, vehicle, 10000, "10.00", 2_000_000_000),
                record(2L, vehicle, 10500, "10.00", 2_000_000_000)));

        assertThat(fuelRecordService.summary(1L, "V10").totalCost()).isEqualTo(4_000_000_000L);
    }

    @Test
    @DisplayName("금액을 비운 다른 통화 기록은 '합계에서 뺀 건수' 에 넣지 않는다")
    void summaryDoesNotCountBlankOtherCurrency() {
        Vehicle vehicle = vehicle(11000);
        FuelRecord blankDollar = record(2L, vehicle, 10500, "25.00", 4567);
        ReflectionTestUtils.setField(blankDollar, "currency", "USD");
        ReflectionTestUtils.setField(blankDollar, "totalCost", null);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(
                record(1L, vehicle, 10000, "30.00", 60000), blankDollar));

        assertThat(fuelRecordService.summary(1L, "V10").otherCurrencyRecordCount()).isZero();
    }

    @Test
    @DisplayName("유류비 합계는 사용자 통화만. 다른 통화는 건수로 밝힌다")
    void summaryCostIsInUserCurrencyOnly() {
        Vehicle vehicle = vehicle(11000);
        FuelRecord dollar = record(2L, vehicle, 10500, "25.00", 4567);
        ReflectionTestUtils.setField(dollar, "currency", "USD");
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(
                record(1L, vehicle, 10000, "30.00", 60000), dollar));

        FuelSummaryResponse summary = fuelRecordService.summary(1L, "V10");

        assertThat(summary.totalCost()).isEqualTo(60000);
        assertThat(summary.currency()).isEqualTo("KRW");
        assertThat(summary.otherCurrencyRecordCount()).isEqualTo(1);
        // 연비는 통화와 무관
        assertThat(summary.averageEfficiency()).isNotNull();
    }

    @Test
    @DisplayName("요약의 합계는 적힌 것만 더한다 — 안 적은 기록이 0 으로 섞이지 않는다")
    void summarySkipsUnrecordedValues() {
        Vehicle vehicle = vehicle(11000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(
                record(1L, vehicle, 10000, "30.00", 60000),
                bare(2L, vehicle, 10500),
                record(3L, vehicle, 11000, "25.00", 50000)));

        FuelSummaryResponse summary = fuelRecordService.summary(1L, "V10");

        // 건수는 셋
        assertThat(summary.recordCount()).isEqualTo(3);
        assertThat(summary.totalCost()).isEqualTo(110000);
        assertThat(summary.totalLiters()).isEqualByComparingTo("55.00");
    }

    @Test
    @DisplayName("금액·주유량을 하나도 안 적었으면 합계는 0 이 아니라 null — 화면이 0원·0L 대신 — 로")
    void summaryTotalsAreNullWhenNothingRecorded() {
        Vehicle vehicle = vehicle(11000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(
                bare(1L, vehicle, 10000), bare(2L, vehicle, 10500)));

        FuelSummaryResponse summary = fuelRecordService.summary(1L, "V10");

        assertThat(summary.recordCount()).isEqualTo(2);
        assertThat(summary.totalCost()).isNull();
        assertThat(summary.totalLiters()).isNull();
    }

    @Test
    @DisplayName("같은 주행거리로 나눠 넣은 주유는 목록 행에서도 합쳐 나눈다 — 묶음이 쪽 경계에 걸려도")
    void listMergesSplitFillAcrossPages() {
        Vehicle vehicle = vehicle(41000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);

        // 40,500km 에서 30L + 15L
        List<FuelRecord> ascending = List.of(
                record(1L, vehicle, 40000, "40.00", 60000),
                record(2L, vehicle, 40500, "30.00", 50000),
                record(3L, vehicle, 40500, "15.00", 25000),
                record(4L, vehicle, 41000, "40.00", 60000));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(ascending);

        // 2쪽(크기 2) = 30L 기록과 첫 기록. 15L 기록은 1쪽
        Pageable pageable = PageRequest.of(1, 2);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(ascending.get(1), ascending.get(0)), pageable, 4));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), eq(40000), any())).thenReturn(Optional.empty());

        FuelRecordResponse first = fuelRecordService.findByVehicle(1L, "V10", pageable).getContent().get(0);

        // 500 ÷ 45. 30L 만이면 16.67
        assertThat(first.efficiency()).isEqualByComparingTo("11.11");
        // 주유량 칸은 자기 값 그대로
        assertThat(first.liters()).isEqualByComparingTo("30.00");
    }

    @Test
    @DisplayName("주행거리는 더 큰데 날짜가 직전 기록보다 이르면 그 행에 표시한다")
    void listMarksDateBeforePrevious() {
        Vehicle vehicle = vehicle(51500);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);

        FuelRecord older = record(1L, vehicle, 51000, "40.00", 70000);
        older.changeFueledAt(LocalDate.of(2026, 10, 1));
        // 51,500km 인데 8/1. 주행거리순으로는 뒤, 날짜로는 앞
        FuelRecord reversed = record(2L, vehicle, 51500, "40.00", 70000);
        reversed.changeFueledAt(LocalDate.of(2026, 8, 1));

        Pageable pageable = PageRequest.of(0, 2);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(reversed, older), pageable, 2));

        Page<FuelRecordResponse> page = fuelRecordService.findByVehicle(1L, "V10", pageable);

        assertThat(page.getContent().get(0).dateBeforePrevious()).isTrue();
        // 직전이 없는 첫 기록은 비교 대상 없음
        assertThat(page.getContent().get(1).dateBeforePrevious()).isFalse();
    }

    @Test
    @DisplayName("주행거리가 같은 직전 기록보다 날짜가 이른 것은 표시하지 않는다 — 같은 자리의 순서는 넣은 순서일 뿐")
    void sameOdometerEarlierDateNotMarked() {
        Vehicle vehicle = vehicle(40500);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);

        FuelRecord first = record(1L, vehicle, 40500, "30.00", 50000);
        first.changeFueledAt(LocalDate.of(2026, 10, 5));
        // 빠뜨린 영수증을 나중에 적음. 같은 40,500km, 하루 앞
        FuelRecord laterEntered = record(2L, vehicle, 40500, "5.00", 9000);
        laterEntered.changeFueledAt(LocalDate.of(2026, 10, 4));

        Pageable pageable = PageRequest.of(0, 2);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(laterEntered, first), pageable, 2));

        Page<FuelRecordResponse> page = fuelRecordService.findByVehicle(1L, "V10", pageable);

        assertThat(page.getContent().get(0).dateBeforePrevious()).isFalse();
    }

    @Test
    @DisplayName("기록이 빠진 것으로 보이는 구간은 목록 행에 표시된다")
    void listMarksMissingRecordSegment() {
        Vehicle vehicle = vehicle(12000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);

        // 평소 400km/40L(10km/L), 마지막 구간만 800km
        List<FuelRecord> ascending = List.of(
                record(1L, vehicle, 10000, "40.00", 60000),
                record(2L, vehicle, 10400, "40.00", 60000),
                record(3L, vehicle, 10800, "40.00", 60000),
                record(4L, vehicle, 11200, "40.00", 60000),
                record(5L, vehicle, 12000, "40.00", 60000));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(ascending);

        // 목록은 내림차순
        Pageable pageable = PageRequest.of(0, 2);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(ascending.get(4), ascending.get(3)), pageable, 5));

        Page<FuelRecordResponse> page = fuelRecordService.findByVehicle(1L, "V10", pageable);

        FuelRecordResponse suspicious = page.getContent().get(0);
        // 값 유지
        assertThat(suspicious.efficiency()).isEqualByComparingTo("20.00");
        assertThat(suspicious.missingRecordSuspected()).isTrue();
        // 50 미만이라 불가능 표시 없음. 한 행에 표시 하나
        assertThat(suspicious.efficiencySuspicious()).isFalse();

        // 평소 구간은 표시 없음
        assertThat(page.getContent().get(1).missingRecordSuspected()).isFalse();
    }

    @Test
    @DisplayName("기준을 페이지가 아니라 이력 전체에서 잡는다 — 같은 행이 페이지마다 달리 판정되면 안 된다")
    void baselineComesFromWholeHistory() {
        Vehicle vehicle = vehicle(12000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);

        List<FuelRecord> ascending = List.of(
                record(1L, vehicle, 10000, "40.00", 60000),
                record(2L, vehicle, 10400, "40.00", 60000),
                record(3L, vehicle, 10800, "40.00", 60000),
                record(4L, vehicle, 11200, "40.00", 60000),
                record(5L, vehicle, 12000, "40.00", 60000));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(ascending);

        Pageable pageable = PageRequest.of(0, 2);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(ascending.get(4), ascending.get(3)), pageable, 5));

        fuelRecordService.findByVehicle(1L, "V10", pageable);

        // 페이지 안 구간 하나뿐. 전체 조회 없이는 평소 기준 불가
        verify(fuelRecordRepository).findAllByVehicleIdOrderByOdometerAscIdAsc(10L);
    }

    @Test
    @DisplayName("평균 연비는 첫 주유량을 뺀 나머지로 나눈다")
    void averageEfficiencyExcludesFirstFill() {
        Vehicle vehicle = vehicle(11000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(
                record(1L, vehicle, 10000, "30.00", 60000),
                record(2L, vehicle, 10500, "25.00", 50000),
                record(3L, vehicle, 11000, "25.00", 50000)));

        FuelSummaryResponse summary = fuelRecordService.summary(1L, "V10");

        assertThat(summary.recordCount()).isEqualTo(3);
        assertThat(summary.totalCost()).isEqualTo(160000);
        assertThat(summary.totalLiters()).isEqualByComparingTo("80.00");
        assertThat(summary.totalDistance()).isEqualTo(1000);
        // 1000km ÷ (80 - 30)L = 20.00. 첫 30L 를 빼지 않으면 12.50
        assertThat(summary.averageEfficiency()).isEqualByComparingTo("20.00");
    }

    @Test
    @DisplayName("기록이 1건뿐이면 평균 연비를 낼 수 없다")
    void averageEfficiencyNeedsTwoRecords() {
        Vehicle vehicle = vehicle(10000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L))
                .thenReturn(List.of(record(1L, vehicle, 10000, "30.00", 60000)));

        FuelSummaryResponse summary = fuelRecordService.summary(1L, "V10");

        assertThat(summary.totalDistance()).isNull();
        assertThat(summary.averageEfficiency()).isNull();
        assertThat(summary.totalCost()).isEqualTo(60000);
    }

    @Test
    @DisplayName("주유 기록을 수정해 주행거리를 올리면 차량 주행거리도 따라 올라간다")
    void updateLiftsVehicleOdometer() {
        Vehicle vehicle = vehicle(10000);
        FuelRecord existing = record(1L, vehicle, 10000, "30.00", 60000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(existing));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), anyInt(), any())).thenReturn(Optional.empty());

        // 자릿수 오타 정정
        fuelRecordService.update(1L, "V10", "R1",
                new FuelRecordUpdateRequest(null, 100000, null, null, null, null, null, null));

        assertThat(existing.getOdometer()).isEqualTo(100000);
        assertThat(vehicle.getOdometer()).isEqualTo(100000);
    }

    @Test
    @DisplayName("수정으로 주행거리를 낮춰도 차량 주행거리는 내려가지 않는다")
    void updateDoesNotLowerVehicleOdometer() {
        Vehicle vehicle = vehicle(50000);
        FuelRecord existing = record(1L, vehicle, 20000, "30.00", 60000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(existing));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), anyInt(), any())).thenReturn(Optional.empty());

        fuelRecordService.update(1L, "V10", "R1",
                new FuelRecordUpdateRequest(null, 15000, null, null, null, null, null, null));

        assertThat(existing.getOdometer()).isEqualTo(15000);
        assertThat(vehicle.getOdometer()).isEqualTo(50000);
    }

    private FuelRecord resetPointAt(Long id, Vehicle vehicle, int odometer, String liters, int cost) {
        FuelRecord record = record(id, vehicle, odometer, liters, cost);
        record.changeResetPoint(true);
        return record;
    }

    @Test
    @DisplayName("연비 초기화 이후 구간만으로 평균을 낸다")
    void averageEfficiencySinceResetPoint() {
        Vehicle vehicle = vehicle(30000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(
                // 초기화 이전. 주행거리 오입력 구간
                record(1L, vehicle, 10000, "90.00", 180000),
                record(2L, vehicle, 10100, "90.00", 180000),
                // 기준점
                resetPointAt(3L, vehicle, 20000, "30.00", 60000),
                record(4L, vehicle, 20500, "25.00", 50000),
                record(5L, vehicle, 21000, "25.00", 50000)));

        FuelSummaryResponse summary = fuelRecordService.summary(1L, "V10");

        // 1000km ÷ (80 - 30)L = 20.00. 초기화 무시 시 11,000km 구간 포함
        assertThat(summary.averageEfficiency()).isEqualByComparingTo("20.00");

        // 건수·비용·주유량·주행은 전체 기준. 초기화 대상은 연비만
        assertThat(summary.totalDistance()).isEqualTo(11000);
        assertThat(summary.recordCount()).isEqualTo(5);
        assertThat(summary.totalCost()).isEqualTo(520000);
        assertThat(summary.totalLiters()).isEqualByComparingTo("260.00");

        // 요약이 두 id 함께 제공
        assertThat(summary.latestRecordId()).isEqualTo("R5");
        assertThat(summary.resetPointId()).isEqualTo("R3");
    }

    @Test
    @DisplayName("기준점이 가장 마지막 기록이면 평균 연비를 낼 수 없다 — 다음 주유부터 계산된다")
    void resetPointAtLatestLeavesNoAverage() {
        Vehicle vehicle = vehicle(20000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(
                record(1L, vehicle, 10000, "30.00", 60000),
                resetPointAt(2L, vehicle, 20000, "30.00", 60000)));

        FuelSummaryResponse summary = fuelRecordService.summary(1L, "V10");

        assertThat(summary.averageEfficiency()).isNull();
        // 통계 칸의 주행은 초기화와 무관
        assertThat(summary.totalDistance()).isEqualTo(10000);
    }

    @Test
    @DisplayName("기준점으로 찍힌 기록 자체는 구간 연비가 없다 — 직전과의 연결이 끊긴다")
    void resetPointBreaksSegment() {
        Vehicle vehicle = vehicle(20000);
        FuelRecord existing = record(2L, vehicle, 20000, "25.00", 50000);
        FuelRecord previous = record(1L, vehicle, 19500, "30.00", 60000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R2", 10L)).thenReturn(Optional.of(existing));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), anyInt(), any())).thenReturn(Optional.of(previous));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(previous, existing));

        // 해제 전 500km ÷ 25L = 20.00
        FuelRecordResponse before = fuelRecordService.update(1L, "V10", "R2",
                new FuelRecordUpdateRequest(null, null, null, null, null, null, null, false));
        assertThat(before.efficiency()).isEqualByComparingTo("20.00");

        FuelRecordResponse after = fuelRecordService.update(1L, "V10", "R2",
                new FuelRecordUpdateRequest(null, null, null, null, null, null, null, true));

        assertThat(after.resetPoint()).isTrue();
        assertThat(after.efficiency()).isNull();
        assertThat(after.distance()).isNull();
    }

    @Test
    @DisplayName("기준점은 차량당 하나 — 새로 찍거나 해제하면 옛 기준점도 지운다")
    void resetPointIsSinglePerVehicle() {
        Vehicle vehicle = vehicle(30000);
        FuelRecord older = resetPointAt(1L, vehicle, 20000, "30.00", 60000);
        FuelRecord latest = record(2L, vehicle, 25000, "30.00", 60000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R2", 10L)).thenReturn(Optional.of(latest));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(older, latest));

        fuelRecordService.update(1L, "V10", "R2",
                new FuelRecordUpdateRequest(null, null, null, null, null, null, null, true));
        assertThat(older.isResetPoint()).isFalse();
        assertThat(latest.isResetPoint()).isTrue();

        // 해제하면 전체 평균. 옛 기준점이 되살아나지 않음
        fuelRecordService.update(1L, "V10", "R2",
                new FuelRecordUpdateRequest(null, null, null, null, null, null, null, false));
        assertThat(older.isResetPoint()).isFalse();
        assertThat(latest.isResetPoint()).isFalse();
    }

    @Test
    @DisplayName("기준점이 아닌 기록에 해제를 보내면 아무 일도 없다 — 지금 기준점이 말없이 풀리지 않게")
    void unsetOnNonResetPointKeepsCurrentResetPoint() {
        Vehicle vehicle = vehicle(30000);
        FuelRecord current = resetPointAt(1L, vehicle, 25000, "30.00", 60000);
        FuelRecord other = record(2L, vehicle, 20000, "30.00", 60000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R2", 10L)).thenReturn(Optional.of(other));
        lenient().when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L))
                .thenReturn(List.of(other, current));

        fuelRecordService.update(1L, "V10", "R2",
                new FuelRecordUpdateRequest(null, null, null, null, null, null, null, false));

        assertThat(current.isResetPoint()).isTrue();
        assertThat(other.isResetPoint()).isFalse();
    }

    @Test
    @DisplayName("기준점보다 앞선 행에는 '기록 빠짐?' 을 붙이지 않는다 — 평균 밖이라 '평균에서 뺐다' 는 말이 거짓")
    void noMissingRecordFlagBeforeResetPoint() {
        Vehicle vehicle = vehicle(12400);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);

        // 평소 400km/40L, 11,600 구간만 800km. 그 뒤 12,000 에서 초기화
        FuelRecord jump = record(4L, vehicle, 11600, "40.00", 60000);
        List<FuelRecord> ascending = List.of(
                record(1L, vehicle, 10000, "40.00", 60000),
                record(2L, vehicle, 10400, "40.00", 60000),
                record(3L, vehicle, 10800, "40.00", 60000),
                jump,
                resetPointAt(5L, vehicle, 12000, "40.00", 60000),
                record(6L, vehicle, 12400, "40.00", 60000));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(ascending);

        Pageable pageable = PageRequest.of(0, 1);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(jump), pageable, 6));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), eq(11600), any()))
                .thenReturn(Optional.of(ascending.get(2)));

        FuelRecordResponse row = fuelRecordService.findByVehicle(1L, "V10", pageable).getContent().get(0);

        assertThat(row.efficiency()).isEqualByComparingTo("20.00");
        assertThat(row.missingRecordSuspected()).isFalse();
    }

    @Test
    @DisplayName("비어 있던 금액을 처음 채우면 지금 통화로, 있던 금액을 고치면 기록의 통화 그대로")
    void firstCostTakesCurrentCurrency() {
        Vehicle vehicle = vehicle(30000);
        FuelRecord noCost = bare(1L, vehicle, 20000);
        FuelRecord priced = record(2L, vehicle, 20500, "30.00", 60000);
        // 기록을 넣은 뒤 통화를 바꿈
        vehicle.getOwner().changeCurrency("USD");
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(noCost));
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R2", 10L)).thenReturn(Optional.of(priced));

        fuelRecordService.update(1L, "V10", "R1",
                new FuelRecordUpdateRequest(null, null, null, 5000, null, null, null, null));
        fuelRecordService.update(1L, "V10", "R2",
                new FuelRecordUpdateRequest(null, null, null, 70000, null, null, null, null));

        assertThat(noCost.getCurrency()).isEqualTo("USD");
        assertThat(priced.getCurrency()).isEqualTo("KRW");
    }

    @Test
    @DisplayName("수정에서 값과 비움이 함께 오면 비움이 이긴다 — 주유량·금액 모두")
    void clearWinsOverValueOnUpdate() {
        Vehicle vehicle = vehicle(30000);
        FuelRecord record = record(1L, vehicle, 20000, "30.00", 60000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(record));

        FuelRecordResponse response = fuelRecordService.update(1L, "V10", "R1",
                new FuelRecordUpdateRequest(null, null, new BigDecimal("50.00"), 90000, true, true, null, null));

        assertThat(record.getLiters()).isNull();
        assertThat(record.getTotalCost()).isNull();
        assertThat(response.liters()).isNull();
        assertThat(response.totalCost()).isNull();
    }

    @Test
    @DisplayName("덜 채운 주유 행은 연비 없이 가득 여부만, 다음 가득 행은 직전 가득부터의 거리·연비")
    void partialFillRowsInList() {
        Vehicle vehicle = vehicle(10600);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        FuelRecord first = record(1L, vehicle, 10000, "40.00", 60000);
        FuelRecord partial = record(2L, vehicle, 10300, "10.00", 15000);
        partial.changeFullTank(false);
        FuelRecord full = record(3L, vehicle, 10600, "30.00", 45000);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(first, partial, full));

        Pageable pageable = PageRequest.of(0, 3);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(full, partial, first), pageable, 3));
        when(fuelRecordRepository.findPrevious(eq(10L), any(), eq(10000), any())).thenReturn(Optional.empty());

        List<FuelRecordResponse> rows = fuelRecordService.findByVehicle(1L, "V10", pageable).getContent();

        // 가득 행: 600km ÷ (10 + 30)L
        assertThat(rows.get(0).distance()).isEqualTo(600);
        assertThat(rows.get(0).efficiency()).isEqualByComparingTo("15.00");
        // 덜 채운 행: 거리는 직전부터, 연비 없음
        assertThat(rows.get(1).fullTank()).isFalse();
        assertThat(rows.get(1).distance()).isEqualTo(300);
        assertThat(rows.get(1).efficiency()).isNull();
    }

    @Test
    @DisplayName("가득 여부를 안 보내면 가득으로 등록한다 — 지금까지의 기록과 같은 뜻")
    void registerDefaultsToFullTank() {
        Vehicle vehicle = vehicle(10000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.save(any(FuelRecord.class))).thenAnswer(i -> i.getArgument(0));

        FuelRecordResponse full = fuelRecordService.register(1L, "V10",
                new FuelRecordRegisterRequest(LocalDate.of(2026, 9, 1), 10000, new BigDecimal("30.00"), 60000, null));
        FuelRecordResponse partial = fuelRecordService.register(1L, "V10",
                new FuelRecordRegisterRequest(LocalDate.of(2026, 9, 2), 10100, new BigDecimal("5.00"), 10000, null, false));

        assertThat(full.fullTank()).isTrue();
        assertThat(partial.fullTank()).isFalse();
    }

    @Test
    @DisplayName("목록은 요청의 sort 를 버리고 주행거리·id 내림차순으로 고정한다 — 연비 계산의 전제")
    void listIgnoresRequestedSort() {
        Vehicle vehicle = vehicle(11000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        fuelRecordService.findByVehicle(1L, "V10", PageRequest.of(1, 5, Sort.by(Sort.Direction.ASC, "fueledAt")));

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(fuelRecordRepository).findByVehicleId(eq(10L), captor.capture());
        assertThat(captor.getValue().getPageNumber()).isEqualTo(1);
        assertThat(captor.getValue().getSort()).isEqualTo(Sort.by(Sort.Direction.DESC, "odometer", "id"));
    }

    private Vehicle electricVehicle(Powertrain powertrain) {
        Vehicle vehicle = vehicle(10000);
        vehicle.changePowertrain(powertrain);
        return vehicle;
    }

    private FuelRecordRegisterRequest chargeRequest(Energy energy, String liters, String kwh) {
        return new FuelRecordRegisterRequest(LocalDate.of(2026, 9, 1), 10200,
                liters == null ? null : new BigDecimal(liters), 9000, null, null, energy,
                kwh == null ? null : new BigDecimal(kwh));
    }

    @Test
    @DisplayName("전기차는 에너지를 안 보내면 충전으로 적고 kWh 를 충전량 칸에 둔다")
    void electricVehicleDefaultsToCharge() {
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(electricVehicle(Powertrain.ELECTRIC));
        when(fuelRecordRepository.save(any(FuelRecord.class))).thenAnswer(i -> i.getArgument(0));

        FuelRecordResponse response = fuelRecordService.register(1L, "V10", chargeRequest(null, null, "30.00"));

        assertThat(response.energy()).isEqualTo(Energy.ELECTRIC);
        assertThat(response.kwh()).isEqualByComparingTo("30.00");
        assertThat(response.liters()).isNull();
        // 단가는 kWh 당. 9000 ÷ 30 = 300
        assertThat(response.pricePerLiter()).isEqualTo(300L);
    }

    @Test
    @DisplayName("동력이 받지 않는 기록은 400 이다 — 전기차에 주유, 연료차에 충전")
    void rejectsEnergyNotAllowed() {
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(electricVehicle(Powertrain.ELECTRIC));

        assertThatThrownBy(() -> fuelRecordService.register(1L, "V10", chargeRequest(Energy.FUEL, "30.00", null)))
                .isInstanceOf(InvalidRequestException.class)
                .extracting("field").isEqualTo("energy");

        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V11")).thenReturn(vehicle(10000));
        assertThatThrownBy(() -> fuelRecordService.register(1L, "V11", chargeRequest(Energy.ELECTRIC, null, "30.00")))
                .isInstanceOf(InvalidRequestException.class)
                .extracting("field").isEqualTo("energy");
        verify(fuelRecordRepository, never()).save(any());
    }

    @Test
    @DisplayName("에너지와 맞지 않는 양 칸은 400 이다 — 충전에 리터, 주유에 kWh")
    void rejectsAmountInWrongUnit() {
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(electricVehicle(Powertrain.PLUG_IN_HYBRID));

        assertThatThrownBy(() -> fuelRecordService.register(1L, "V10", chargeRequest(Energy.ELECTRIC, "30.00", null)))
                .isInstanceOf(InvalidRequestException.class)
                .extracting("field").isEqualTo("liters");
        assertThatThrownBy(() -> fuelRecordService.register(1L, "V10", chargeRequest(Energy.FUEL, null, "30.00")))
                .isInstanceOf(InvalidRequestException.class)
                .extracting("field").isEqualTo("kwh");
    }

    @Test
    @DisplayName("요약은 연비와 전비를 따로 내고, 건수·비용은 함께 센다")
    void summarySplitsEnergies() {
        Vehicle vehicle = electricVehicle(Powertrain.PLUG_IN_HYBRID);
        FuelRecord fuel1 = record(1L, vehicle, 10000, "30.00", 60000);
        FuelRecord charge1 = new FuelRecord(vehicle, Energy.ELECTRIC, LocalDate.of(2026, 9, 2), 10100,
                new BigDecimal("10.00"), 3000, "KRW", null);
        ReflectionTestUtils.setField(charge1, "id", 2L);
        ReflectionTestUtils.setField(charge1, "publicId", "R2");
        FuelRecord charge2 = new FuelRecord(vehicle, Energy.ELECTRIC, LocalDate.of(2026, 9, 3), 10300,
                new BigDecimal("40.00"), 12000, "KRW", null);
        ReflectionTestUtils.setField(charge2, "id", 3L);
        ReflectionTestUtils.setField(charge2, "publicId", "R3");
        FuelRecord fuel2 = record(4L, vehicle, 10600, "25.00", 50000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L))
                .thenReturn(List.of(fuel1, charge1, charge2, fuel2));

        FuelSummaryResponse summary = fuelRecordService.summary(1L, "V10");

        assertThat(summary.recordCount()).isEqualTo(4);
        assertThat(summary.totalCost()).isEqualTo(125000L);
        assertThat(summary.totalLiters()).isEqualByComparingTo("55.00");
        // 600km ÷ 25L
        assertThat(summary.averageEfficiency()).isEqualByComparingTo("24.00");
        assertThat(summary.latestRecordId()).isEqualTo("R4");
        // 200km ÷ 40kWh
        assertThat(summary.electric().recordCount()).isEqualTo(2);
        assertThat(summary.electric().totalKwh()).isEqualByComparingTo("50.00");
        assertThat(summary.electric().averageEfficiency()).isEqualByComparingTo("5.00");
        assertThat(summary.electric().latestRecordId()).isEqualTo("R3");
    }

    @Test
    @DisplayName("수정은 날짜·메모·가득 여부도 보낸 것만 바꾸고, 메모의 공백만은 비움으로")
    void updateDateMemoFullTank() {
        Vehicle vehicle = vehicle(30000);
        FuelRecord record = record(1L, vehicle, 20000, "30.00", 60000);
        record.changeMemo("셀프");
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(record));

        fuelRecordService.update(1L, "V10", "R1",
                new FuelRecordUpdateRequest(LocalDate.of(2026, 8, 15), null, null, null, null, null, null, null, false));

        assertThat(record.getFueledAt()).isEqualTo(LocalDate.of(2026, 8, 15));
        assertThat(record.isFullTank()).isFalse();
        assertThat(record.getMemo()).isEqualTo("셀프");
        assertThat(record.getLiters()).isEqualByComparingTo("30.00");

        fuelRecordService.update(1L, "V10", "R1",
                new FuelRecordUpdateRequest(null, null, null, null, null, null, "   ", null));
        assertThat(record.getMemo()).isNull();
    }

    @Test
    @DisplayName("유종은 보낸 것만 바꾸고 clear 로 비운다. 충전 기록에 보내면 400")
    void updateFuelType() {
        Vehicle vehicle = vehicle(30000);
        FuelRecord record = record(1L, vehicle, 20000, "30.00", 60000);
        FuelRecord charge = new FuelRecord(vehicle, Energy.ELECTRIC, LocalDate.of(2026, 9, 1), 10100,
                new BigDecimal("30.00"), 9000, "KRW", null);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(record));
        when(fuelRecordRepository.findByPublicIdAndVehicleId("C1", 10L)).thenReturn(Optional.of(charge));

        assertThat(fuelRecordService.update(1L, "V10", "R1", fuelTypeUpdate(FuelType.PREMIUM_GASOLINE, null))
                .fuelType()).isEqualTo(FuelType.PREMIUM_GASOLINE);
        fuelRecordService.update(1L, "V10", "R1", fuelTypeUpdate(null, null));
        assertThat(record.getFuelType()).isEqualTo(FuelType.PREMIUM_GASOLINE);
        fuelRecordService.update(1L, "V10", "R1", fuelTypeUpdate(null, true));
        assertThat(record.getFuelType()).isNull();

        assertThatThrownBy(() -> fuelRecordService.update(1L, "V10", "C1", fuelTypeUpdate(FuelType.DIESEL, null)))
                .isInstanceOf(InvalidRequestException.class);
        assertThat(charge.getFuelType()).isNull();
    }

    @Test
    @DisplayName("등록은 보낸 유종을 적고, 안 보내면 차량의 유종으로 채우지 않고 모름으로 둔다")
    void registerFuelType() {
        Vehicle vehicle = vehicle(10000);
        vehicle.changeFuelType(FuelType.GASOLINE);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.save(any(FuelRecord.class))).thenAnswer(invocation -> invocation.getArgument(0));

        assertThat(fuelRecordService.register(1L, "V10", new FuelRecordRegisterRequest(LocalDate.of(2026, 9, 1),
                10100, null, null, null, null, null, null, FuelType.LPG)).fuelType()).isEqualTo(FuelType.LPG);
        assertThat(fuelRecordService.register(1L, "V10", new FuelRecordRegisterRequest(LocalDate.of(2026, 9, 2),
                10200, null, null, null)).fuelType()).isNull();
    }

    private FuelRecordUpdateRequest fuelTypeUpdate(FuelType fuelType, Boolean clear) {
        return new FuelRecordUpdateRequest(null, null, null, null, null, null, null, null, null, null, null,
                fuelType, clear);
    }

    @Test
    @DisplayName("충전 기록의 수정은 kWh 칸만 받는다 — 리터 값은 400, 리터 비움은 무시")
    void updateChargeUsesKwhOnly() {
        Vehicle vehicle = electricVehicle(Powertrain.ELECTRIC);
        FuelRecord charge = new FuelRecord(vehicle, Energy.ELECTRIC, LocalDate.of(2026, 9, 1), 10100,
                new BigDecimal("30.00"), 9000, "KRW", null);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("C1", 10L)).thenReturn(Optional.of(charge));

        assertThatThrownBy(() -> fuelRecordService.update(1L, "V10", "C1", new FuelRecordUpdateRequest(null, null,
                new BigDecimal("99.00"), null, null, null, null, null)))
                .isInstanceOf(InvalidRequestException.class);

        fuelRecordService.update(1L, "V10", "C1", new FuelRecordUpdateRequest(null, null, null,
                null, true, null, null, null, null, new BigDecimal("42.50"), null));
        assertThat(charge.getKwh()).isEqualByComparingTo("42.50");
        assertThat(charge.getLiters()).isNull();

        fuelRecordService.update(1L, "V10", "C1", new FuelRecordUpdateRequest(null, null, null,
                null, null, null, null, null, null, new BigDecimal("10.00"), true));
        assertThat(charge.getKwh()).isNull();
    }

    @Test
    @DisplayName("삭제는 그 차의 기록을 찾아 지운다")
    void deleteRemovesRecord() {
        Vehicle vehicle = vehicle(30000);
        FuelRecord record = record(1L, vehicle, 20000, "30.00", 60000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(record));

        fuelRecordService.delete(1L, "V10", "R1");

        verify(fuelRecordRepository).delete(record);
    }

    @Test
    @DisplayName("다른 차 경로로 온 기록 id 는 404 FUEL_RECORD_NOT_FOUND — 지우지 않는다")
    void deleteOtherVehiclesRecordIsNotFound() {
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle(30000));
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R9", 10L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> fuelRecordService.delete(1L, "V10", "R9"))
                .isInstanceOf(ResourceNotFoundException.class)
                .satisfies(e -> assertThat(((ApiException) e).getCode()).isEqualTo(ErrorCode.FUEL_RECORD_NOT_FOUND));
        verify(fuelRecordRepository, never()).delete(any(FuelRecord.class));
    }

    private FuelRecord charge(Long id, Vehicle vehicle, int odometer, String kwh) {
        FuelRecord record = new FuelRecord(vehicle, Energy.ELECTRIC, LocalDate.of(2026, 9, 1), odometer,
                kwh == null ? null : new BigDecimal(kwh), null, "KRW", null);
        ReflectionTestUtils.setField(record, "id", id);
        ReflectionTestUtils.setField(record, "publicId", "R" + id);
        return record;
    }

    @Test
    @DisplayName("목록 행의 직전은 같은 에너지의 앞 행 — 사이의 충전을 건너뛰고, 쪽 안에 없으면 그 에너지로 한 번 묻는다")
    void listPreviousSkipsOtherEnergy() {
        Vehicle vehicle = electricVehicle(Powertrain.PLUG_IN_HYBRID);
        vehicle.liftOdometerTo(11000);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        FuelRecord fuelLatest = record(4L, vehicle, 11000, "25.00", 50000);
        FuelRecord chargeMid = charge(3L, vehicle, 10800, "20.00");
        FuelRecord fuelPrev = record(2L, vehicle, 10500, "25.00", 50000);
        FuelRecord chargeOld = charge(1L, vehicle, 10000, "30.00");
        List<FuelRecord> items = List.of(fuelLatest, chargeMid, fuelPrev);
        Pageable pageable = PageRequest.of(0, 3);
        when(fuelRecordRepository.findByVehicleId(eq(10L), any(Pageable.class))).thenReturn(new PageImpl<>(items, pageable, 4));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L))
                .thenReturn(List.of(chargeOld, fuelPrev, chargeMid, fuelLatest));
        when(fuelRecordRepository.findPrevious(10L, Energy.ELECTRIC, 10800, 3L)).thenReturn(Optional.of(chargeOld));
        when(fuelRecordRepository.findPrevious(10L, Energy.FUEL, 10500, 2L)).thenReturn(Optional.empty());

        List<FuelRecordResponse> rows = fuelRecordService.findByVehicle(1L, "V10", pageable).getContent();

        // 주유 11000 의 직전은 쪽 안의 주유 10500(충전 10800 이 아니라). 500km ÷ 25L
        assertThat(rows.get(0).distance()).isEqualTo(500);
        assertThat(rows.get(0).efficiency()).isEqualByComparingTo("20.00");
        // 충전 10800 의 직전은 쪽 밖의 충전 10000. 800km ÷ 20kWh
        assertThat(rows.get(1).distance()).isEqualTo(800);
        assertThat(rows.get(1).efficiency()).isEqualByComparingTo("40.00");
        // 주유 10500 은 앞 주유가 없음
        assertThat(rows.get(2).distance()).isNull();
        verify(fuelRecordRepository, never()).findPrevious(eq(10L), eq(Energy.FUEL), eq(11000), any());
    }

    @Test
    @DisplayName("기준점은 에너지마다 하나 — 주유 기준점을 찍어도 충전 기준점은 남는다")
    void resetPointPerEnergy() {
        Vehicle vehicle = electricVehicle(Powertrain.PLUG_IN_HYBRID);
        vehicle.liftOdometerTo(30000);
        FuelRecord chargeReset = charge(1L, vehicle, 20000, "30.00");
        chargeReset.changeResetPoint(true);
        FuelRecord fuelReset = resetPointAt(2L, vehicle, 21000, "30.00", 60000);
        FuelRecord fuel = record(3L, vehicle, 25000, "30.00", 60000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R3", 10L)).thenReturn(Optional.of(fuel));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L))
                .thenReturn(List.of(chargeReset, fuelReset, fuel));

        fuelRecordService.update(1L, "V10", "R3",
                new FuelRecordUpdateRequest(null, null, null, null, null, null, null, true));

        assertThat(fuel.isResetPoint()).isTrue();
        assertThat(fuelReset.isResetPoint()).isFalse();
        assertThat(chargeReset.isResetPoint()).isTrue();
    }

    @Test
    @DisplayName("이미 기준점인 기록에 다시 찍어도 기준점 그대로")
    void resetPointTwiceStays() {
        Vehicle vehicle = vehicle(30000);
        FuelRecord reset = resetPointAt(1L, vehicle, 25000, "30.00", 60000);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(fuelRecordRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(reset));
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of(reset));

        fuelRecordService.update(1L, "V10", "R1",
                new FuelRecordUpdateRequest(null, null, null, null, null, null, null, true));

        assertThat(reset.isResetPoint()).isTrue();
    }

    @Test
    @DisplayName("충전량 합계는 적힌 것만 더하고, 하나도 없으면 0 이 아니라 null. 충전이 없으면 건수 0")
    void electricTotalKwh() {
        Vehicle vehicle = electricVehicle(Powertrain.ELECTRIC);
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);

        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L))
                .thenReturn(List.of(charge(1L, vehicle, 10000, "30.00"), charge(2L, vehicle, 10100, null),
                        charge(3L, vehicle, 10200, "12.50")));
        assertThat(fuelRecordService.summary(1L, "V10").electric().totalKwh()).isEqualByComparingTo("42.50");

        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L))
                .thenReturn(List.of(charge(1L, vehicle, 10000, null), charge(2L, vehicle, 10100, null)));
        FuelSummaryResponse unknown = fuelRecordService.summary(1L, "V10");
        assertThat(unknown.electric().totalKwh()).isNull();
        assertThat(unknown.electric().recordCount()).isEqualTo(2);

        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(List.of());
        FuelSummaryResponse none = fuelRecordService.summary(1L, "V10");
        assertThat(none.electric().recordCount()).isZero();
        assertThat(none.electric().averageEfficiency()).isNull();
        assertThat(none.electric().latestRecordId()).isNull();
    }
}
