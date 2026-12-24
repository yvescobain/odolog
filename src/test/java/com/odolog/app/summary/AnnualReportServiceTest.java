package com.odolog.app.summary;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.response.NextServiceResponse;
import com.odolog.app.summary.dto.response.AnnualReportResponse;
import com.odolog.app.summary.dto.response.AnnualReportResponse.ServiceLine;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.MonthlyCost;
import com.odolog.app.user.UserToday;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AnnualReportServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 24);

    @Mock
    private VehicleService vehicleService;

    @Mock
    private MaintenanceRecordRepository maintenanceRecordRepository;

    @Mock
    private ServiceIntervalRepository serviceIntervalRepository;

    @Mock
    private FuelRecordRepository fuelRecordRepository;

    @Mock
    private ExpenseRepository expenseRepository;

    @Mock
    private UserToday userToday;

    @InjectMocks
    private AnnualReportService annualReportService;

    private Vehicle car;

    @BeforeEach
    void setUp() {
        car = new Vehicle(new User("owner@odolog.com", "encoded", "차주"), "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(car, "id", 10L);
        car.updateOdometer(20_000);
        lenient().when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(car);
        lenient().when(userToday.of(1L)).thenReturn(TODAY);
    }

    /** 리포지토리와 같은 순서로 넘길 것. 정비는 최근 순, 주유는 주행거리 오름차순 */
    private AnnualReportResponse report(int year, List<MaintenanceRecord> records, List<FuelRecord> fuels,
                                        List<Expense> expenses) {
        when(maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(10L)).thenReturn(records);
        when(fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(10L)).thenReturn(fuels);
        when(expenseRepository.findByVehicleId(10L)).thenReturn(expenses);
        return annualReportService.report(1L, "V10", year);
    }

    private MaintenanceRecord service(ServiceType type, Integer cost, String currency, Integer odometer, String date) {
        return new MaintenanceRecord(car, type, null, cost, currency, odometer, LocalDate.parse(date));
    }

    private FuelRecord fuel(int odometer, Integer cost, String date) {
        return new FuelRecord(car, LocalDate.parse(date), odometer, new BigDecimal("40"), cost, "KRW", null);
    }

    private Expense expense(int amount, String date) {
        return new Expense(car, ExpenseCategory.INSURANCE, amount, "KRW", LocalDate.parse(date), null);
    }

    @Test
    @DisplayName("그해 기록만 더하고, 거리는 전년도 마지막 기록부터 잰다")
    void sumsOnlyThatYear() {
        AnnualReportResponse report = report(2026,
                List.of(service(ServiceType.ENGINE_OIL, 80_000, "KRW", 15_000, "2026-06-10"),
                        service(ServiceType.TIRE, 500_000, "KRW", 9_000, "2025-06-10")),
                List.of(fuel(10_000, 60_000, "2025-12-20"), fuel(20_000, 70_000, "2026-12-01")),
                List.of(expense(850_000, "2026-03-02"), expense(1, "2024-03-02")));

        assertThat(report.fuelCost()).isEqualTo(70_000);
        assertThat(report.maintenanceCost()).isEqualTo(80_000);
        assertThat(report.expenseCost()).isEqualTo(850_000);
        assertThat(report.totalCost()).isEqualTo(1_000_000);
        assertThat(report.recordCount()).isEqualTo(3);
        assertThat(report.distance().km()).isEqualTo(10_000);
        assertThat(report.distance().from()).isEqualTo("2025-12-20");
        assertThat(report.distance().costPerKm()).isEqualByComparingTo("100");
        assertThat(report.years()).containsExactly(2026, 2025, 2024);

        assertThat(report.monthly()).hasSize(12);
        assertThat(report.monthly()).filteredOn(month -> month.cost() > 0).extracting(MonthlyCost::month)
                .containsExactly("2026-03", "2026-06", "2026-12");
    }

    @Test
    @DisplayName("기록이 하나도 없어도 0 으로 채운 12칸 — 거리는 0 이 아니라 null")
    void emptyYear() {
        AnnualReportResponse report = report(2026, List.of(), List.of(), List.of());

        assertThat(report.totalCost()).isZero();
        assertThat(report.recordCount()).isZero();
        assertThat(report.monthly()).hasSize(12).allSatisfy(month -> assertThat(month.cost()).isZero());
        assertThat(report.distance()).isNull();
        assertThat(report.services()).isEmpty();
        assertThat(report.nextServices()).isEmpty();
        assertThat(report.years()).containsExactly(2026);
    }

    @Test
    @DisplayName("기록 없는 지난 해를 열어도 고를 수 있는 해에 들어 있고, 다음 정비는 오늘 기준으로 남는다")
    void pastYearWithoutRecords() {
        AnnualReportResponse report = report(2023,
                List.of(service(ServiceType.ENGINE_OIL, 80_000, "KRW", 19_000, "2026-12-01")), List.of(), List.of());

        assertThat(report.years()).containsExactly(2026, 2023);
        assertThat(report.services()).isEmpty();
        assertThat(report.today()).isEqualTo(TODAY);
        assertThat(report.nextServices()).extracting(NextServiceResponse::type)
                .containsExactly(ServiceType.ENGINE_OIL);
    }

    @Test
    @DisplayName("다른 통화는 합계에서 빼고 건수로 밝히되, 정비 목록에는 그 통화 그대로 남는다")
    void otherCurrency() {
        AnnualReportResponse report = report(2026,
                List.of(service(ServiceType.TIRE, 4_567, "USD", null, "2026-06-10")), List.of(), List.of());

        assertThat(report.totalCost()).isZero();
        assertThat(report.otherCurrencyCount()).isEqualTo(1);
        ServiceLine line = report.services().get(0);
        assertThat(line.cost()).isEqualTo(4_567);
        assertThat(line.currency()).isEqualTo("USD");
        assertThat(line.odometer()).isNull();
    }

    @Test
    @DisplayName("금액을 적은 기록이 없으면 거리는 알려도 km당 비용은 null — 공짜로 탄 것처럼 보이지 않게")
    void noPrice() {
        AnnualReportResponse report = report(2026, List.of(),
                List.of(fuel(10_000, null, "2026-01-10"), fuel(12_000, null, "2026-05-10")), List.of());

        assertThat(report.distance().km()).isEqualTo(2_000);
        assertThat(report.distance().costPerKm()).isNull();
    }

    @Test
    @DisplayName("정비 목록은 날짜 오름차순, 권장 주기가 없는 종류는 다음 정비에서만 빠진다")
    void serviceOrder() {
        AnnualReportResponse report = report(2026,
                List.of(service(ServiceType.OTHER, null, "KRW", null, "2026-09-01"),
                        service(ServiceType.ENGINE_OIL, 80_000, "KRW", 15_000, "2026-02-01")),
                List.of(), List.of());

        assertThat(report.services()).extracting(ServiceLine::type)
                .containsExactly(ServiceType.ENGINE_OIL, ServiceType.OTHER);
        assertThat(report.services().get(1).cost()).isNull();
        assertThat(report.nextServices()).extracting(NextServiceResponse::type)
                .containsExactly(ServiceType.ENGINE_OIL);
    }

    @ParameterizedTest
    @DisplayName("내년 이후와 1900년 이전은 400")
    @ValueSource(ints = {2027, 1899, 0, -1, Integer.MAX_VALUE})
    void rejectsYearOutOfRange(int year) {
        assertThatThrownBy(() -> annualReportService.report(1L, "V10", year))
                .isInstanceOfSatisfying(InvalidRequestException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.INVALID_PARAMETER));
        verifyNoInteractions(maintenanceRecordRepository, fuelRecordRepository, expenseRepository);
    }

    @Test
    @DisplayName("볼 수 없는 차면 기록을 읽기 전에 404")
    void notAccessible() {
        when(vehicleService.findAccessibleVehicle(2L, "V10"))
                .thenThrow(new ResourceNotFoundException(ErrorCode.VEHICLE_NOT_FOUND, "없음"));

        assertThatThrownBy(() -> annualReportService.report(2L, "V10", 9999))
                .isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(maintenanceRecordRepository, fuelRecordRepository, expenseRepository);
    }

    @Test
    @DisplayName("1900년은 볼 수 있고, 시간대를 바꿔 '내년'이 된 기록의 해는 고를 수 없다 — 고르면 400 이라")
    void yearBounds() {
        AnnualReportResponse report = report(1900,
                List.of(service(ServiceType.ENGINE_OIL, 80_000, "KRW", null, "2027-01-01")), List.of(), List.of());

        assertThat(report.years()).containsExactly(2026, 1900);
    }
}
