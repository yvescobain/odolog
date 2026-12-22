package com.odolog.app.summary;

import com.odolog.app.vehicle.domain.VehicleColor;
import com.odolog.app.maintenance.domain.ServiceInterval;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.renewal.RenewalRepository;
import com.odolog.app.renewal.domain.Renewal;
import com.odolog.app.renewal.domain.RenewalKind;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.summary.dto.response.HomeSummaryResponse;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.Vehicle;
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
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HomeSummaryServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 9, 17);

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

    @InjectMocks
    private HomeSummaryService homeSummaryService;

    private Vehicle vehicle(Long id, String plate, int odometer) {
        User owner = new User("owner@odolog.com", "encoded", "차주");
        ReflectionTestUtils.setField(owner, "id", 1L);
        Vehicle vehicle = new Vehicle(owner, plate, "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", id);
        vehicle.updateOdometer(odometer);
        return vehicle;
    }

    private MaintenanceRecord record(Long id, Vehicle vehicle, ServiceType type, int cost, LocalDate date) {
        MaintenanceRecord record = new MaintenanceRecord(vehicle, type, null, cost, "KRW", 10000, date);
        ReflectionTestUtils.setField(record, "id", id);
        // 단언용 공개 id 고정
        ReflectionTestUtils.setField(record, "publicId", "R" + id);
        return record;
    }

    private FuelRecord fuel(Long id, Vehicle vehicle, int odometer, String liters, int cost, LocalDate date) {
        FuelRecord record = new FuelRecord(vehicle, date, odometer, new BigDecimal(liters), cost, "KRW", null);
        ReflectionTestUtils.setField(record, "id", id);
        // 단언용 공개 id 고정
        ReflectionTestUtils.setField(record, "publicId", "R" + id);
        return record;
    }

    private void given(List<Vehicle> vehicles, List<MaintenanceRecord> records, List<FuelRecord> fuels) {
        when(vehicleRepository.findAllAccessibleBy(1L)).thenReturn(vehicles);
        when(maintenanceRecordRepository.findAllAccessibleBy(1L))
                .thenReturn(records);
        when(fuelRecordRepository.findAllAccessibleBy(1L)).thenReturn(fuels);
    }

    @Test
    @DisplayName("금액을 비운 다른 통화 기록은 뺀 수에 넣지 않는다")
    void doesNotCountBlankOtherCurrency() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        MaintenanceRecord blankDollar = record(2L, car, ServiceType.TIRE, 4567, TODAY);
        ReflectionTestUtils.setField(blankDollar, "currency", "USD");
        ReflectionTestUtils.setField(blankDollar, "cost", null);
        given(List.of(car), List.of(blankDollar), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.otherCurrencyRecordCount()).isZero();
        // 빼지 않았으니 월별·종류별 건수에는 들어감
        assertThat(summary.byType()).extracting(HomeSummaryResponse.TypeCost::type)
                .containsExactly(ServiceType.TIRE);
        assertThat(summary.monthly().get(summary.monthly().size() - 1).count()).isEqualTo(1);
    }

    @Test
    @DisplayName("차량 줄에 그 차의 다음 정비를 모두 싣는다 — 주기가 없는 종류는 빼고, 남은 양은 다가오는 정비와 같은 값")
    void putsNextServicesOnEachVehicleLine() {
        Vehicle first = vehicle(10L, "12가3456", 14000);
        Vehicle second = vehicle(20L, "34나5678", 16000);
        given(List.of(first, second), List.of(
                record(1L, first, ServiceType.ENGINE_OIL, 80000, TODAY),
                record(2L, first, ServiceType.OTHER, 80000, TODAY),
                record(3L, second, ServiceType.ENGINE_OIL, 80000, TODAY)), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        // 엔진오일 5,000km 주기, 10,000km 에 정비
        assertThat(summary.vehicles().get(0).nextServices())
                .extracting(HomeSummaryResponse.RoadService::type, HomeSummaryResponse.RoadService::remainingKm,
                        HomeSummaryResponse.RoadService::overdue)
                .containsExactly(tuple(ServiceType.ENGINE_OIL, 1000, false));
        assertThat(summary.vehicles().get(1).nextServices())
                .extracting(HomeSummaryResponse.RoadService::remainingKm, HomeSummaryResponse.RoadService::overdue)
                .containsExactly(tuple(-1000, true));
    }

    @Test
    @DisplayName("사용자 통화가 아닌 기록은 금액 합계에서 빼고 뺀 수를 밝힌다")
    void excludesOtherCurrencyFromCost() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        MaintenanceRecord won = record(1L, car, ServiceType.ENGINE_OIL, 80000, TODAY);
        MaintenanceRecord dollar = record(2L, car, ServiceType.TIRE, 4567, TODAY);
        ReflectionTestUtils.setField(dollar, "currency", "USD");
        given(List.of(car), List.of(won, dollar), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        // 80000원 + $45.67 을 더하면 어느 통화도 아닌 숫자
        assertThat(summary.totalCost()).isEqualTo(80000);
        assertThat(summary.currency()).isEqualTo("KRW");
        assertThat(summary.otherCurrencyRecordCount()).isEqualTo(1);
        // 건수는 전체, 종류별 비용은 같은 통화만
        assertThat(summary.recordCount()).isEqualTo(2);
        assertThat(summary.byType()).extracting(HomeSummaryResponse.TypeCost::type)
                .containsExactly(ServiceType.ENGINE_OIL);
    }

    @Test
    @DisplayName("비용을 모르는 정비는 합계에서 0, 최근 활동에서는 null — 0원으로 보이지 않게")
    void unknownMaintenanceCost() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        MaintenanceRecord unknown = record(1L, car, ServiceType.ENGINE_OIL, 0, TODAY);
        ReflectionTestUtils.setField(unknown, "cost", null);
        MaintenanceRecord known = record(2L, car, ServiceType.TIRE, 80000, TODAY);
        given(List.of(car), List.of(unknown, known), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.maintenanceCost()).isEqualTo(80000);
        assertThat(summary.recordCount()).isEqualTo(2);
        assertThat(summary.recent())
                .filteredOn(activity -> activity.recordId().equals("R1"))
                .singleElement()
                .satisfies(activity -> assertThat(activity.cost()).isNull());
    }

    @Test
    @DisplayName("총 비용은 정비비와 유류비를 합친 값이고, 구성도 함께 준다")
    void totalsIncludeFuel() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        given(List.of(car),
                List.of(record(1L, car, ServiceType.ENGINE_OIL, 80000, LocalDate.of(2026, 9, 1))),
                List.of(fuel(1L, car, 49000, "30.00", 68000, LocalDate.of(2026, 9, 5))));

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.vehicleCount()).isEqualTo(1);
        assertThat(summary.totalOdometer()).isEqualTo(50000);
        assertThat(summary.recordCount()).isEqualTo(2);
        assertThat(summary.maintenanceCost()).isEqualTo(80000);
        assertThat(summary.fuelCost()).isEqualTo(68000);
        assertThat(summary.totalCost()).isEqualTo(148000);
    }

    @Test
    @DisplayName("월별은 항상 12칸이고 기록 없는 달은 0이다")
    void monthlyAlwaysTwelve() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        given(List.of(car),
                List.of(record(1L, car, ServiceType.ENGINE_OIL, 80000, LocalDate.of(2026, 9, 1))),
                List.of(fuel(1L, car, 49000, "30.00", 68000, LocalDate.of(2026, 9, 5))));

        List<HomeSummaryResponse.MonthlyCost> monthly = homeSummaryService.summarize(1L, TODAY, "KRW").monthly();

        assertThat(monthly).hasSize(12);
        // 2026-09 기준 12칸 → 2025-10 시작
        assertThat(monthly.get(0).month()).isEqualTo("2025-10");
        assertThat(monthly.get(11).month()).isEqualTo("2026-09");

        HomeSummaryResponse.MonthlyCost september = monthly.get(11);
        assertThat(september.maintenanceCost()).isEqualTo(80000);
        assertThat(september.fuelCost()).isEqualTo(68000);
        assertThat(september.cost()).isEqualTo(148000);
        assertThat(september.count()).isEqualTo(2);

        assertThat(monthly.get(0).cost()).isZero();
    }

    @Test
    @DisplayName("종류별은 기록 있는 종류만, 비용 내림차순이다")
    void byTypeOnlyRecorded() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        given(List.of(car), List.of(
                record(1L, car, ServiceType.ENGINE_OIL, 50000, LocalDate.of(2026, 9, 1)),
                record(2L, car, ServiceType.TRANSMISSION_FLUID, 200000, LocalDate.of(2026, 8, 1)),
                record(3L, car, ServiceType.ENGINE_OIL, 50000, LocalDate.of(2026, 7, 1))),
                List.of());

        List<HomeSummaryResponse.TypeCost> byType = homeSummaryService.summarize(1L, TODAY, "KRW").byType();

        // 15종 중 기록 있는 2종만
        assertThat(byType).hasSize(2);
        assertThat(byType.get(0).type()).isEqualTo(ServiceType.TRANSMISSION_FLUID);
        assertThat(byType.get(0).cost()).isEqualTo(200000);
        assertThat(byType.get(1).type()).isEqualTo(ServiceType.ENGINE_OIL);
        assertThat(byType.get(1).cost()).isEqualTo(100000);
        assertThat(byType.get(1).count()).isEqualTo(2);
        assertThat(byType.get(1).pricedCount()).isEqualTo(2);
    }

    @Test
    @DisplayName("종류별 금액 건수는 금액을 적은 기록만 센다 — 0원과 모름을 가른다")
    void byTypeCountsPricedRecords() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        MaintenanceRecord unpriced = new MaintenanceRecord(car, ServiceType.TIRE, null, null, "KRW", 10000,
                LocalDate.of(2026, 9, 1));
        ReflectionTestUtils.setField(unpriced, "id", 2L);
        ReflectionTestUtils.setField(unpriced, "publicId", "R2");
        given(List.of(car), List.of(
                record(1L, car, ServiceType.ENGINE_OIL, 0, LocalDate.of(2026, 9, 2)),
                unpriced),
                List.of());

        List<HomeSummaryResponse.TypeCost> byType = homeSummaryService.summarize(1L, TODAY, "KRW").byType();

        // 둘 다 합계는 0. 엔진오일은 0원에 했고, 타이어는 금액을 모름
        assertThat(byType).extracting(HomeSummaryResponse.TypeCost::type, HomeSummaryResponse.TypeCost::pricedCount)
                .containsExactlyInAnyOrder(
                        tuple(ServiceType.ENGINE_OIL, 1),
                        tuple(ServiceType.TIRE, 0));
    }

    @Test
    @DisplayName("차량별 평균 연비는 첫 주유량을 뺀 나머지로 나눈다")
    void averageEfficiencyExcludesFirstFill() {
        Vehicle car = vehicle(10L, "12가3456", 11000);
        given(List.of(car), List.of(), List.of(
                fuel(1L, car, 10000, "30.00", 60000, LocalDate.of(2026, 7, 1)),
                fuel(2L, car, 10500, "25.00", 50000, LocalDate.of(2026, 8, 1)),
                fuel(3L, car, 11000, "25.00", 50000, LocalDate.of(2026, 9, 1))));

        HomeSummaryResponse.VehicleLine line = homeSummaryService.summarize(1L, TODAY, "KRW").vehicles().get(0);

        // 1000km ÷ (80 - 30)L = 20.00. 첫 30L 를 빼지 않으면 12.50
        assertThat(line.averageEfficiency()).isEqualByComparingTo("20.00");
    }

    @Test
    @DisplayName("주유 기록이 1건뿐이면 평균 연비를 낼 수 없다")
    void averageEfficiencyNeedsTwo() {
        Vehicle car = vehicle(10L, "12가3456", 10000);
        given(List.of(car), List.of(),
                List.of(fuel(1L, car, 10000, "30.00", 60000, LocalDate.of(2026, 9, 1))));

        assertThat(homeSummaryService.summarize(1L, TODAY, "KRW").vehicles().get(0).averageEfficiency()).isNull();
    }

    @Test
    @DisplayName("최근 활동: 금액을 안 적은 주유는 0 이 아니라 null — 한 건 표시에서 0 은 \"0원에 넣었다\" 로 읽힌다")
    void recentKeepsUnknownCostAsNull() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        FuelRecord bare = new FuelRecord(car, LocalDate.of(2026, 9, 12), 50000, null, null, "KRW", null);
        ReflectionTestUtils.setField(bare, "id", 1L);
        given(List.of(car), List.of(), List.of(bare));

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.recent().get(0).cost()).isNull();
        // 합계에서는 0
        assertThat(summary.fuelCost()).isZero();
    }

    @Test
    @DisplayName("최근 활동은 날짜 내림차순, 같은 날이면 정비가 주유보다 앞선다")
    void recentOrder() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        LocalDate sameDay = LocalDate.of(2026, 9, 10);
        given(List.of(car), List.of(
                record(9L, car, ServiceType.ENGINE_OIL, 80000, sameDay),
                record(7L, car, ServiceType.TIRE, 300000, sameDay)),
                List.of(
                        fuel(3L, car, 49000, "30.00", 68000, sameDay),
                        fuel(1L, car, 50000, "30.00", 70000, LocalDate.of(2026, 9, 12))));

        List<HomeSummaryResponse.RecentActivity> recent = homeSummaryService.summarize(1L, TODAY, "KRW").recent();

        assertThat(recent).extracting(HomeSummaryResponse.RecentActivity::kind)
                .containsExactly("FUEL", "MAINTENANCE", "MAINTENANCE", "FUEL");
        // 같은 날짜면 정비 먼저
        assertThat(recent.get(1).recordId()).isEqualTo("R9");
        assertThat(recent.get(2).recordId()).isEqualTo("R7");
        // 차량 이름은 이미 읽은 목록에서
        assertThat(recent.get(0).vehicleName()).isEqualTo("현대 아반떼");
    }

    @Test
    @DisplayName("차량이 없으면 전부 0이고 월별은 여전히 12칸이다")
    void emptyGarage() {
        given(List.of(), List.of(), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.vehicleCount()).isZero();
        assertThat(summary.totalCost()).isZero();
        assertThat(summary.vehicles()).isEmpty();
        assertThat(summary.recent()).isEmpty();
        assertThat(summary.byType()).isEmpty();
        assertThat(summary.monthly()).hasSize(12);
    }

    @Test
    @DisplayName("차량이 둘이면 정비 수·지남/곧·평균 연비를 차량마다 따로 낸다 — 다른 통화 주유는 합계에서만 빠진다")
    void twoVehiclesKeepTheirOwnLines() {
        Vehicle overdueCar = vehicle(10L, "12가3456", 50000);
        Vehicle soonCar = vehicle(20L, "34나5678", 14500);
        // 첫 차: 엔진오일 2025-01-01 → 6개월 지남. 둘째 차: 10,000km 에 엔진오일 → 15,000km 까지 500km 남아 곧
        MaintenanceRecord oldOil = record(1L, overdueCar, ServiceType.ENGINE_OIL, 80000, LocalDate.of(2025, 1, 1));
        MaintenanceRecord recentOil = record(2L, soonCar, ServiceType.ENGINE_OIL, 70000, LocalDate.of(2026, 8, 1));
        FuelRecord dollarFuel = fuel(3L, overdueCar, 49000, "40.00", 6000, LocalDate.of(2026, 8, 1));
        ReflectionTestUtils.setField(dollarFuel, "currency", "USD");
        FuelRecord wonFuel = fuel(4L, overdueCar, 49500, "40.00", 70000, LocalDate.of(2026, 9, 1));
        FuelRecord soonFirst = fuel(5L, soonCar, 14000, "30.00", 50000, LocalDate.of(2026, 8, 15));
        FuelRecord soonSecond = fuel(6L, soonCar, 14400, "20.00", 40000, LocalDate.of(2026, 9, 10));
        given(List.of(overdueCar, soonCar), List.of(recentOil, oldOil),
                List.of(soonFirst, soonSecond, dollarFuel, wonFuel));

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        HomeSummaryResponse.VehicleLine first = summary.vehicles().stream()
                .filter(line -> line.plateNumber().equals("12가3456")).findFirst().orElseThrow();
        HomeSummaryResponse.VehicleLine second = summary.vehicles().stream()
                .filter(line -> line.plateNumber().equals("34나5678")).findFirst().orElseThrow();

        assertThat(first.maintenanceCount()).isEqualTo(1);
        assertThat(first.overdueServiceCount()).isEqualTo(1);
        assertThat(first.dueSoonServiceCount()).isZero();
        // 500km ÷ 40L. 다른 차의 주유가 섞이면 값이 달라짐
        assertThat(first.averageEfficiency()).isEqualByComparingTo("12.50");

        assertThat(second.overdueServiceCount()).isZero();
        assertThat(second.dueSoonServiceCount()).isEqualTo(1);
        assertThat(second.averageEfficiency()).isEqualByComparingTo("20.00");

        // 달러 주유는 금액 합계에서만 빠지고 밝힘
        assertThat(summary.otherCurrencyRecordCount()).isEqualTo(1);
        assertThat(summary.totalCost()).isEqualTo(80000 + 70000 + 70000 + 50000 + 40000);
    }

    @Test
    @DisplayName("다가오는 정비는 모든 차량을 섞어 지남 → 곧 → 남은 몫 순이고, 남은 km·날을 오늘 기준으로 준다 — 주기 없는 종류는 뺀다")
    void upcomingAcrossVehicles() {
        Vehicle overdueCar = vehicle(10L, "12가3456", 50000);
        Vehicle soonCar = vehicle(20L, "34나5678", 14500);
        ReflectionTestUtils.setField(overdueCar, "publicId", "V10");
        ReflectionTestUtils.setField(soonCar, "publicId", "V20");
        // 기록은 모두 10,000km 에서 함
        MaintenanceRecord farFilter = record(1L, soonCar, ServiceType.AIR_FILTER, 20000, LocalDate.of(2026, 9, 1));
        MaintenanceRecord soonOil = record(2L, soonCar, ServiceType.ENGINE_OIL, 70000, LocalDate.of(2026, 8, 1));
        MaintenanceRecord other = record(3L, soonCar, ServiceType.OTHER, 10000, LocalDate.of(2026, 7, 1));
        MaintenanceRecord oldOil = record(4L, overdueCar, ServiceType.ENGINE_OIL, 80000, LocalDate.of(2025, 1, 1));
        given(List.of(soonCar, overdueCar), List.of(farFilter, soonOil, other, oldOil), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.upcomingTotal()).isEqualTo(3);
        assertThat(summary.upcoming())
                .extracting(HomeSummaryResponse.UpcomingService::vehicleId, HomeSummaryResponse.UpcomingService::type,
                        HomeSummaryResponse.UpcomingService::overdue, HomeSummaryResponse.UpcomingService::dueSoon,
                        HomeSummaryResponse.UpcomingService::remainingKm, HomeSummaryResponse.UpcomingService::remainingDays)
                .containsExactly(
                        // 15,000km·2025-07-01 를 지남
                        tuple("V10", ServiceType.ENGINE_OIL, true, false, -35000, -443),
                        // 15,000km 까지 500km
                        tuple("V20", ServiceType.ENGINE_OIL, false, true, 500, 137),
                        tuple("V20", ServiceType.AIR_FILTER, false, false, 15500, 349));
        assertThat(summary.upcoming().get(0).vehicleName()).isEqualTo("현대 아반떼");
    }

    @Test
    @DisplayName("다가오는 정비는 다섯 건까지만 싣고 전체 수는 따로 준다")
    void upcomingLimitedToFive() {
        Vehicle car = vehicle(10L, "12가3456", 10000);
        List<ServiceType> types = List.of(ServiceType.ENGINE_OIL, ServiceType.COOLANT, ServiceType.BRAKE_PAD,
                ServiceType.TIRE, ServiceType.BATTERY, ServiceType.WIPER);
        List<MaintenanceRecord> records = new java.util.ArrayList<>();
        for (int i = 0; i < types.size(); i++) {
            records.add(record((long) i + 1, car, types.get(i), 10000, LocalDate.of(2026, 9, 1)));
        }
        given(List.of(car), records, List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.upcoming()).hasSize(5);
        assertThat(summary.upcomingTotal()).isEqualTo(6);
    }

    @Test
    @DisplayName("다가오는 정비 중 여유 있는 것은 주기의 비율이 아니라 남은 날이 짧은 순이다")
    void upcomingRestByDaysLeft() {
        Vehicle car = vehicle(10L, "12가3456", 10000);
        // 배터리 36개월 주기 중 1년 지남(2/3 남음, 약 2년) · 에어컨 필터 12개월 주기 중 3개월 지남(3/4 남음, 약 9개월)
        MaintenanceRecord battery = record(1L, car, ServiceType.BATTERY, 10000, TODAY.minusYears(1));
        MaintenanceRecord cabin = record(2L, car, ServiceType.CABIN_FILTER, 10000, TODAY.minusMonths(3));
        given(List.of(car), List.of(cabin, battery), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.upcoming()).extracting(HomeSummaryResponse.UpcomingService::type)
                .containsExactly(ServiceType.CABIN_FILTER, ServiceType.BATTERY);
    }

    @Test
    @DisplayName("주행거리 기준 정비는 그 차의 하루 평균으로 예상 날을 싣고, 그 날로 줄 선다")
    void upcomingEstimatedByPace() {
        Vehicle car = vehicle(10L, "12가3456", 13000);
        // 타이밍 벨트(km 만) 10,000km → 110,000km. 하루 50km 로 남은 97,000km 는 1,940일
        // 배터리(36개월) 1년 전 → 약 2년(730일) 남음. 예상이 없으면 타이밍 벨트는 끝으로 감
        MaintenanceRecord belt = record(1L, car, ServiceType.TIMING_BELT, 10000, TODAY.minusDays(60));
        MaintenanceRecord battery = undatedOdometer(2L, car, ServiceType.BATTERY, TODAY.minusYears(1));
        given(List.of(car), List.of(belt, battery), List.of(
                fuel(3L, car, 10000, "40", 70000, TODAY.minusDays(60)),
                fuel(4L, car, 13000, "40", 70000, TODAY)));

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        HomeSummaryResponse.UpcomingService beltLine = summary.upcoming().stream()
                .filter(line -> line.type() == ServiceType.TIMING_BELT).findFirst().orElseThrow();
        assertThat(beltLine.estimatedDate()).isEqualTo(TODAY.plusDays(1940));
        assertThat(beltLine.estimatedDays()).isEqualTo(1940);
        assertThat(summary.upcoming()).extracting(HomeSummaryResponse.UpcomingService::type)
                .containsExactly(ServiceType.BATTERY, ServiceType.TIMING_BELT);
    }

    @Test
    @DisplayName("예상 날이 날짜 기준보다 가까우면 그 날로 앞에 선다")
    void upcomingSortedBySoonerEstimate() {
        Vehicle car = vehicle(10L, "12가3456", 108000);
        // 타이밍 벨트 남은 2,000km(아직 곧 아님) → 하루 50km 로 40일. 배터리는 약 2년
        // 벨트 기록은 1년 밖이라 하루 평균에 안 들어감
        MaintenanceRecord belt = record(1L, car, ServiceType.TIMING_BELT, 10000, TODAY.minusDays(400));
        MaintenanceRecord battery = undatedOdometer(2L, car, ServiceType.BATTERY, TODAY.minusYears(1));
        given(List.of(car), List.of(battery, belt), List.of(
                fuel(3L, car, 105000, "40", 70000, TODAY.minusDays(60)),
                fuel(4L, car, 108000, "40", 70000, TODAY)));

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.upcoming()).extracting(HomeSummaryResponse.UpcomingService::type)
                .containsExactly(ServiceType.TIMING_BELT, ServiceType.BATTERY);
    }

    @Test
    @DisplayName("날짜로 돌아오는 일은 마감 이른 순 5건과 전체 수를 싣는다")
    void renewals() {
        Vehicle car = vehicle(10L, "12가3456", 10000);
        given(List.of(car), List.of(), List.of());
        List<Renewal> all = new java.util.ArrayList<>();
        for (int day = -1; day < 5; day++) {
            Renewal renewal = new Renewal(car, RenewalKind.TAX, null, TODAY.plusDays(day), 12);
            ReflectionTestUtils.setField(renewal, "publicId", "N" + (day + 1));
            all.add(renewal);
        }
        when(renewalRepository.findAllAccessibleBy(1L)).thenReturn(all);

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.renewalTotal()).isEqualTo(6);
        assertThat(summary.renewals()).hasSize(5);
        HomeSummaryResponse.UpcomingRenewal first = summary.renewals().get(0);
        assertThat(first.overdue()).isTrue();
        assertThat(first.remainingDays()).isEqualTo(-1);
        assertThat(first.vehicleName()).isEqualTo("현대 아반떼");
        assertThat(summary.renewals().get(1).dueSoon()).isTrue();
    }

    /** 주행거리를 안 적은 정비. 하루 평균 계산에 안 들어감 */
    private MaintenanceRecord undatedOdometer(Long id, Vehicle vehicle, ServiceType type, LocalDate date) {
        MaintenanceRecord record = new MaintenanceRecord(vehicle, type, null, null, "KRW", null, date);
        ReflectionTestUtils.setField(record, "id", id);
        ReflectionTestUtils.setField(record, "publicId", "R" + id);
        return record;
    }

    private Expense expense(Long id, Vehicle vehicle, ExpenseCategory category, int amount, String currency,
                            LocalDate date) {
        Expense expense = new Expense(vehicle, category, amount, currency, date, null);
        ReflectionTestUtils.setField(expense, "id", id);
        ReflectionTestUtils.setField(expense, "publicId", "E" + id);
        return expense;
    }

    @Test
    @DisplayName("지출은 합계·월별·종류별·최근에 들어가고, 다른 통화 지출은 금액에서 빼고 수를 밝힌다")
    void includesExpenses() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        given(List.of(car), List.of(record(1L, car, ServiceType.ENGINE_OIL, 80000, TODAY)), List.of());
        when(expenseRepository.findAllAccessibleBy(1L)).thenReturn(List.of(
                expense(3L, car, ExpenseCategory.TOLL, 3000, "KRW", TODAY),
                expense(2L, car, ExpenseCategory.INSURANCE, 900000, "KRW", TODAY.minusMonths(1)),
                expense(1L, car, ExpenseCategory.PARKING, 500, "USD", TODAY)));

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.expenseCost()).isEqualTo(903000);
        assertThat(summary.totalCost()).isEqualTo(983000);
        assertThat(summary.recordCount()).isEqualTo(4);
        assertThat(summary.otherCurrencyRecordCount()).isEqualTo(1);
        HomeSummaryResponse.MonthlyCost thisMonth = summary.monthly().get(11);
        assertThat(thisMonth.expenseCost()).isEqualTo(3000);
        assertThat(thisMonth.cost()).isEqualTo(83000);
        assertThat(thisMonth.count()).isEqualTo(2);
        assertThat(summary.monthly().get(10).expenseCost()).isEqualTo(900000);
        assertThat(summary.byExpenseCategory())
                .extracting(HomeSummaryResponse.CategoryCost::category, HomeSummaryResponse.CategoryCost::cost)
                .containsExactly(tuple(ExpenseCategory.INSURANCE, 900000L), tuple(ExpenseCategory.TOLL, 3000L));
        // 같은 날짜면 정비 → 지출
        assertThat(summary.recent()).extracting(HomeSummaryResponse.RecentActivity::kind)
                .startsWith("MAINTENANCE", "EXPENSE", "EXPENSE");
        assertThat(summary.recent().get(1).category()).isEqualTo(ExpenseCategory.TOLL);
    }

    @Test
    @DisplayName("공유받은 차는 차량별 줄에 주인 닉네임을, 내 차는 null — 색은 이름으로")
    void sharedVehicleLineCarriesOwnerNickname() {
        Vehicle mine = vehicle(10L, "12가3456", 50000);
        mine.changeColor(VehicleColor.RED);
        User mom = new User("mom@odolog.com", "encoded", "엄마");
        ReflectionTestUtils.setField(mom, "id", 2L);
        Vehicle shared = new Vehicle(mom, "34나5678", "기아", "카니발", 2020);
        ReflectionTestUtils.setField(shared, "id", 20L);
        given(List.of(mine, shared), List.of(), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.vehicles())
                .extracting(HomeSummaryResponse.VehicleLine::plateNumber, HomeSummaryResponse.VehicleLine::ownerNickname,
                        HomeSummaryResponse.VehicleLine::color)
                .containsExactly(tuple("12가3456", null, "RED"), tuple("34나5678", "엄마", null));
    }

    @Test
    @DisplayName("만든 종류는 종류별 비용에서 이름마다 따로 묶고, 최근 활동·다가오는 정비에 그 이름을 싣는다")
    void customTypesKeepTheirNames() {
        Vehicle car = vehicle(10L, "12가3456", 50000);
        User owner = car.getOwner();
        CustomServiceType blackbox = new CustomServiceType(owner, "블랙박스 점검", null, 12);
        CustomServiceType hipass = new CustomServiceType(owner, "하이패스", null, 24);
        MaintenanceRecord first = new MaintenanceRecord(car, ServiceType.OTHER, blackbox, null, 30000, "KRW", null, TODAY.minusMonths(2));
        MaintenanceRecord second = new MaintenanceRecord(car, ServiceType.OTHER, hipass, null, 10000, "KRW", null, TODAY.minusMonths(1));
        ReflectionTestUtils.setField(first, "id", 1L);
        ReflectionTestUtils.setField(second, "id", 2L);
        given(List.of(car), List.of(first, second), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.byType())
                .extracting(HomeSummaryResponse.TypeCost::type, HomeSummaryResponse.TypeCost::customTypeName,
                        HomeSummaryResponse.TypeCost::cost)
                .containsExactlyInAnyOrder(tuple(ServiceType.OTHER, "블랙박스 점검", 30000L),
                        tuple(ServiceType.OTHER, "하이패스", 10000L));
        assertThat(summary.recent()).extracting(HomeSummaryResponse.RecentActivity::customTypeName)
                .containsExactly("하이패스", "블랙박스 점검");
        assertThat(summary.upcoming()).extracting(HomeSummaryResponse.UpcomingService::customTypeName)
                .containsExactly("블랙박스 점검", "하이패스");
    }

    @Test
    @DisplayName("지난 정비끼리는 주기 중 더 많이 넘긴 쪽이 먼저 — 차량 상세의 급함과 같게")
    void overdueSortedByHowFarPast() {
        Vehicle slightly = vehicle(10L, "12가3456", 16000);
        Vehicle badly = vehicle(20L, "34나5678", 30000);
        ReflectionTestUtils.setField(slightly, "publicId", "V10");
        ReflectionTestUtils.setField(badly, "publicId", "V20");
        // 둘 다 10,000km 에서 엔진오일. 더 많이 달린 차가 주기를 더 많이 넘김
        MaintenanceRecord a = record(1L, slightly, ServiceType.ENGINE_OIL, 80000, TODAY.minusMonths(1));
        MaintenanceRecord b = record(2L, badly, ServiceType.ENGINE_OIL, 80000, TODAY.minusMonths(1));
        given(List.of(slightly, badly), List.of(a, b), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.upcoming())
                .extracting(HomeSummaryResponse.UpcomingService::vehicleId, HomeSummaryResponse.UpcomingService::overdue)
                .containsExactly(tuple("V20", true), tuple("V10", true));
    }

    @Test
    @DisplayName("차량별로 바꾼 주기는 그 차에만 — 다른 차는 기본 주기로 판정")
    void intervalOverrideAppliesToItsVehicleOnly() {
        Vehicle custom = vehicle(10L, "12가3456", 12000);
        Vehicle plain = vehicle(20L, "34나5678", 12000);
        ReflectionTestUtils.setField(custom, "publicId", "V10");
        ReflectionTestUtils.setField(plain, "publicId", "V20");
        MaintenanceRecord a = record(1L, custom, ServiceType.ENGINE_OIL, 80000, TODAY.minusMonths(1));
        MaintenanceRecord b = record(2L, plain, ServiceType.ENGINE_OIL, 80000, TODAY.minusMonths(1));
        given(List.of(custom, plain), List.of(a, b), List.of());
        // 10,000km 에서 했으니 1,000km 주기면 이미 지남
        when(serviceIntervalRepository.findAllAccessibleBy(1L))
                .thenReturn(List.of(new ServiceInterval(custom, ServiceType.ENGINE_OIL, 1000, null)));

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.upcoming())
                .extracting(HomeSummaryResponse.UpcomingService::vehicleId, HomeSummaryResponse.UpcomingService::overdue)
                .containsExactly(tuple("V10", true), tuple("V20", false));
    }

    @Test
    @DisplayName("날짜·주행거리 둘 다 있는 정비는 날짜 기준과 예상 날 중 이른 쪽으로 줄 선다")
    void upcomingUsesSoonerOfDateAndEstimate() {
        Vehicle car = vehicle(10L, "12가3456", 13000);
        // 엔진오일 10,000km·30일 전 → 다음 15,000km·5개월 뒤. 하루 50km 로 남은 2,000km 는 40일
        // 배터리는 약 2년. 예상 날을 안 쓰면 오일은 약 150일
        MaintenanceRecord oil = record(1L, car, ServiceType.ENGINE_OIL, 10000, TODAY.minusDays(30));
        MaintenanceRecord battery = undatedOdometer(2L, car, ServiceType.BATTERY, TODAY.minusYears(1));
        MaintenanceRecord cabin = undatedOdometer(5L, car, ServiceType.CABIN_FILTER, TODAY.minusMonths(6));
        given(List.of(car), List.of(battery, cabin, oil), List.of(
                fuel(3L, car, 10000, "40", 70000, TODAY.minusDays(60)),
                fuel(4L, car, 13000, "40", 70000, TODAY)));

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        HomeSummaryResponse.UpcomingService oilLine = summary.upcoming().get(0);
        assertThat(oilLine.type()).isEqualTo(ServiceType.ENGINE_OIL);
        assertThat(oilLine.estimatedDays()).isEqualTo(40);
        assertThat(oilLine.remainingDays()).isGreaterThan(40);
        // 에어컨 필터(약 6개월 남음)가 배터리(약 2년)보다 앞
        assertThat(summary.upcoming()).extracting(HomeSummaryResponse.UpcomingService::type)
                .containsExactly(ServiceType.ENGINE_OIL, ServiceType.CABIN_FILTER, ServiceType.BATTERY);
    }

    @Test
    @DisplayName("곧인 것끼리는 여러 차를 섞어 주기 중 남은 몫이 작은 쪽이 먼저 — 차량 순서와 무관")
    void dueSoonAcrossVehiclesByShare() {
        Vehicle roomy = vehicle(10L, "11가1111", 14200);
        Vehicle tight = vehicle(20L, "22나2222", 14500);
        // 둘 다 엔진오일 10,000km(5,000km 주기). 남은 800km(0.16) · 500km(0.10)
        MaintenanceRecord roomyOil = record(1L, roomy, ServiceType.ENGINE_OIL, 10000, TODAY.minusDays(10));
        MaintenanceRecord tightOil = record(2L, tight, ServiceType.ENGINE_OIL, 10000, TODAY.minusDays(10));
        given(List.of(roomy, tight), List.of(roomyOil, tightOil), List.of());

        HomeSummaryResponse summary = homeSummaryService.summarize(1L, TODAY, "KRW");

        assertThat(summary.upcoming()).allSatisfy(line -> {
            assertThat(line.dueSoon()).isTrue();
            assertThat(line.overdue()).isFalse();
        });
        assertThat(summary.upcoming()).extracting(HomeSummaryResponse.UpcomingService::remainingKm)
                .containsExactly(500, 800);
    }
}
