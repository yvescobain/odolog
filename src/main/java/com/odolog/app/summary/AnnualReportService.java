package com.odolog.app.summary;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.NextService;
import com.odolog.app.maintenance.dto.response.NextServiceResponse;
import com.odolog.app.summary.dto.response.AnnualReportResponse;
import com.odolog.app.summary.dto.response.AnnualReportResponse.Distance;
import com.odolog.app.summary.dto.response.AnnualReportResponse.ServiceLine;
import com.odolog.app.summary.dto.response.AnnualReportResponse.VehicleInfo;
import com.odolog.app.user.UserToday;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.AnnualDistance;
import com.odolog.app.vehicle.domain.DrivingPace;
import com.odolog.app.vehicle.domain.Vehicle;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

/**
 * 차 한 대의 연간 리포트. 홈 요약처럼 읽어서 합치기만 하는 조회 전용
 * 소유 확인만 VehicleService 에 맡기고 나머지는 리포지토리 주입
 */
@Service
@Transactional(readOnly = true)
public class AnnualReportService {

    private static final int MONTHS = 12;

    private final VehicleService vehicleService;
    private final MaintenanceRecordRepository maintenanceRecordRepository;
    private final ServiceIntervalRepository serviceIntervalRepository;
    private final FuelRecordRepository fuelRecordRepository;
    private final ExpenseRepository expenseRepository;
    private final UserToday userToday;

    public AnnualReportService(VehicleService vehicleService,
                               MaintenanceRecordRepository maintenanceRecordRepository,
                               ServiceIntervalRepository serviceIntervalRepository,
                               FuelRecordRepository fuelRecordRepository,
                               ExpenseRepository expenseRepository,
                               UserToday userToday) {
        this.vehicleService = vehicleService;
        this.maintenanceRecordRepository = maintenanceRecordRepository;
        this.serviceIntervalRepository = serviceIntervalRepository;
        this.fuelRecordRepository = fuelRecordRepository;
        this.expenseRepository = expenseRepository;
        this.userToday = userToday;
    }

    public AnnualReportResponse report(Long requesterId, String vehicleId, int year) {
        // 권한 먼저. 남의 차에는 연도가 틀려도 404
        Vehicle vehicle = vehicleService.findAccessibleVehicle(requesterId, vehicleId);
        LocalDate today = userToday.of(requesterId);
        rejectOutOfRange(year, today);

        // 전체 이력. 전년도 마지막 기록(주행 거리)·다음 정비·고를 수 있는 해에 다른 해의 기록도 필요
        List<MaintenanceRecord> allRecords =
                maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(vehicle.getId());
        List<FuelRecord> allFuels = fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(vehicle.getId());
        List<Expense> allExpenses = expenseRepository.findByVehicleId(vehicle.getId());

        List<MaintenanceRecord> records = allRecords.stream()
                .filter(record -> record.getServiceDate().getYear() == year).toList();
        List<FuelRecord> fuels = allFuels.stream()
                .filter(record -> record.getFueledAt().getYear() == year).toList();
        List<Expense> expenses = allExpenses.stream()
                .filter(expense -> expense.getExpenseDate().getYear() == year).toList();

        // 공유받은 사람이 봐도 주인의 통화. 기록이 그 통화로 저장됨
        String currency = vehicle.getOwner().getCurrency();
        CostBreakdown costs = CostBreakdown.of(records, fuels, expenses, currency);
        List<DrivingPace.Reading> readings = HomeSummaryService.readings(allRecords, allFuels);

        return new AnnualReportResponse(
                VehicleInfo.from(vehicle),
                year,
                years(allRecords, allFuels, allExpenses, year, today),
                today,
                currency,
                records.size() + fuels.size() + expenses.size(),
                costs.otherCurrencyCount(),
                costs.totalCost(),
                costs.fuelCost(),
                costs.maintenanceCost(),
                costs.expenseCost(),
                costs.monthly(YearMonth.of(year, 1), MONTHS),
                AnnualDistance.of(readings, year)
                        .map(distance -> Distance.from(distance,
                                costs.hasPrice() ? distance.costPerKm(costs.totalCost()) : null))
                        .orElse(null),
                serviceLines(records),
                nextServices(vehicle, allRecords, readings, today));
    }

    /** 조회는 최근 순. 종이에서는 한 해를 처음부터 읽게 뒤집음(같은 날은 넣은 순서) */
    private static List<ServiceLine> serviceLines(List<MaintenanceRecord> latestFirst) {
        List<ServiceLine> lines = new ArrayList<>(latestFirst.stream().map(ServiceLine::from).toList());
        Collections.reverse(lines);
        return lines;
    }

    private static void rejectOutOfRange(int year, LocalDate today) {
        if (year < InputLimits.MIN_RECORD_DATE.getYear() || year > today.getYear()) {
            throw new InvalidRequestException(ErrorCode.INVALID_PARAMETER,
                    "year: 볼 수 없는 연도입니다 (%d)".formatted(year), "year");
        }
    }

    private static List<Integer> years(List<MaintenanceRecord> records, List<FuelRecord> fuels,
                                       List<Expense> expenses, int year, LocalDate today) {
        Stream<LocalDate> dates = Stream.of(
                        records.stream().map(MaintenanceRecord::getServiceDate),
                        fuels.stream().map(FuelRecord::getFueledAt),
                        expenses.stream().map(Expense::getExpenseDate))
                .flatMap(stream -> stream);

        return Stream.concat(dates.map(LocalDate::getYear), Stream.of(year, today.getYear()))
                // 시간대를 서쪽으로 바꾸면 1월 1일 기록이 '내년'일 수 있음. 고르면 400 이라 제외
                .filter(candidate -> candidate <= today.getYear())
                .distinct()
                .sorted(Comparator.reverseOrder())
                .toList();
    }

    private List<NextServiceResponse> nextServices(Vehicle vehicle, List<MaintenanceRecord> records,
                                                   List<DrivingPace.Reading> readings, LocalDate today) {
        DrivingPace pace = DrivingPace.of(readings, today).orElse(null);

        return NextService.of(records, serviceIntervalRepository.findByVehicleId(vehicle.getId()),
                        vehicle.getOdometer(), today, pace)
                .stream()
                // 권장 주기가 없는 종류는 할 시점이 없음
                .filter(next -> next.nextOdometer() != null || next.nextDate() != null)
                .map(next -> NextServiceResponse.from(next, vehicle.getOdometer(), today))
                .toList();
    }
}
