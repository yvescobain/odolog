package com.odolog.app.account;

import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import com.odolog.app.account.dto.response.AccountExportResponse;
import com.odolog.app.vehicle.domain.BodyType;
import com.odolog.app.vehicle.domain.VehicleColor;
import tools.jackson.databind.ObjectMapper;
import com.odolog.app.account.dto.request.AccountRestoreRequest;
import com.odolog.app.account.dto.response.AccountRestoreResponse;
import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.maintenance.CustomServiceTypeRepository;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.renewal.RenewalRepository;
import com.odolog.app.renewal.domain.Renewal;
import com.odolog.app.renewal.domain.RenewalKind;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceInterval;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.FuelType;
import com.odolog.app.vehicle.domain.Powertrain;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 내보낸 JSON 을 그대로 다른 계정에 가져오면 같은 차·기록·주기·기준점이 생기는지
 * 두 쪽 DTO 가 따로 있어 한쪽에만 칸을 더하면 조용히 빠짐. 실제 JSON 을 거쳐 확인
 */
@SpringBootTest
class AccountExportRestoreRoundTripTest {

    @Autowired
    private AccountExportService accountExportService;

    @Autowired
    private AccountRestoreService accountRestoreService;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private VehicleRepository vehicleRepository;

    @Autowired
    private MaintenanceRecordRepository maintenanceRecordRepository;

    @Autowired
    private ServiceIntervalRepository serviceIntervalRepository;

    @Autowired
    private FuelRecordRepository fuelRecordRepository;

    @Autowired
    private ExpenseRepository expenseRepository;

    @Autowired
    private RenewalRepository renewalRepository;

    @Autowired
    private CustomServiceTypeRepository customServiceTypeRepository;

    @AfterEach
    void tearDown() {
        // 자식 먼저
        renewalRepository.deleteAll();
        expenseRepository.deleteAll();
        fuelRecordRepository.deleteAll();
        serviceIntervalRepository.deleteAll();
        maintenanceRecordRepository.deleteAll();
        customServiceTypeRepository.deleteAll();
        vehicleRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    @DisplayName("내보낸 파일을 새 계정에 넣으면 연식 없는 차·정비·주유(덜 채움 포함)·기준점·차량별 주기가 그대로 생긴다")
    void exportThenRestoreRecreatesEverything() throws Exception {
        User source = userRepository.save(new User("source@odolog.com", "encoded-pw", "원본"));
        // 연식 없는 옛 차량. 가져오기가 연식을 필수로 받던 때는 이 파일이 통째로 400
        Vehicle vehicle = new Vehicle(source, "12가3456", "기아", "카니발", null);
        vehicle.updateOdometer(41000);
        // 플러그인. 동력과 충전 기록이 같이 돌아오는지
        vehicle.changePowertrain(Powertrain.PLUG_IN_HYBRID);
        vehicle.changeFuelType(FuelType.GASOLINE);
        vehicleRepository.save(vehicle);
        maintenanceRecordRepository.save(new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, "합성유", 90000,
                "KRW", 40000, LocalDate.of(2026, 5, 1)));
        fuelRecordRepository.save(new FuelRecord(vehicle, LocalDate.of(2026, 8, 1), 40500,
                new BigDecimal("40.00"), 70000, "KRW", "첫 주유"));
        FuelRecord partial = new FuelRecord(vehicle, LocalDate.of(2026, 8, 15), 40700,
                new BigDecimal("10.00"), 18000, "KRW", null);
        partial.changeFullTank(false);
        partial.changeFuelType(FuelType.PREMIUM_GASOLINE);
        fuelRecordRepository.save(partial);
        fuelRecordRepository.save(new FuelRecord(vehicle, Energy.ELECTRIC, LocalDate.of(2026, 8, 20), 40800,
                new BigDecimal("12.50"), 4000, "KRW", null));
        FuelRecord reset = new FuelRecord(vehicle, LocalDate.of(2026, 9, 1), 41000,
                new BigDecimal("35.50"), 62000, "KRW", null);
        reset.changeResetPoint(true);
        fuelRecordRepository.save(reset);
        serviceIntervalRepository.save(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 10000, 12));
        expenseRepository.save(new Expense(vehicle, ExpenseCategory.INSURANCE, 4567, "USD",
                LocalDate.of(2026, 3, 1), "연간 보험"));
        renewalRepository.save(new Renewal(vehicle, RenewalKind.OTHER, "리스 만기", LocalDate.of(2028, 2, 29), null));
        CustomServiceType dashcam = customServiceTypeRepository.save(
                new CustomServiceType(source, "블랙박스 점검", null, 12));
        maintenanceRecordRepository.save(new MaintenanceRecord(vehicle, ServiceType.OTHER, dashcam, null, null,
                "KRW", null, LocalDate.of(2026, 4, 1)));

        // 화면이 하는 그대로: 받은 JSON 문자열을 다시 보냄
        String file = objectMapper.writeValueAsString(accountExportService.export(source.getId(), Instant.now()));
        AccountRestoreRequest request = objectMapper.readValue(file, AccountRestoreRequest.class);

        User target = userRepository.save(new User("target@odolog.com", "encoded-pw", "대상"));
        // 같은 이름(대소문자·공백만 다른 것이 아니라 그대로)이 이미 있으면 새로 만들지 않고 그 종류를 씀
        customServiceTypeRepository.save(new CustomServiceType(target, "블랙박스 점검", null, 6));
        AccountRestoreResponse result = accountRestoreService.restore(target.getId(), request);

        assertThat(result.addedVehicles()).isEqualTo(1);
        assertThat(result.addedMaintenanceRecords()).isEqualTo(2);
        assertThat(result.addedServiceTypes()).isZero();
        assertThat(result.addedFuelRecords()).isEqualTo(4);
        assertThat(result.addedServiceIntervals()).isEqualTo(1);
        assertThat(result.addedExpenses()).isEqualTo(1);
        assertThat(result.addedRenewals()).isEqualTo(1);

        Vehicle restored = vehicleRepository.findAllByOwnerId(target.getId()).get(0);
        assertThat(restored.getModelYear()).isNull();
        assertThat(restored.getOdometer()).isEqualTo(41000);
        assertThat(restored.getPowertrain()).isEqualTo(Powertrain.PLUG_IN_HYBRID);
        assertThat(restored.getFuelType()).isEqualTo(FuelType.GASOLINE);

        // 기록은 대상 계정의 같은 이름 종류를 가리키고, 그 종류의 주기는 그대로(6개월)
        assertThat(maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(restored.getId()))
                .filteredOn(record -> record.getCustomType() != null)
                .singleElement()
                .satisfies(record -> {
                    assertThat(record.getType()).isEqualTo(ServiceType.OTHER);
                    assertThat(record.getCustomType().getName()).isEqualTo("블랙박스 점검");
                    assertThat(record.getCustomType().getIntervalMonths()).isEqualTo(6);
                });
        assertThat(customServiceTypeRepository.findByOwnerIdOrderByNameAscIdAsc(target.getId())).hasSize(1);

        List<FuelRecord> fuels = fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(restored.getId());
        assertThat(fuels).extracting(FuelRecord::getOdometer).containsExactly(40500, 40700, 40800, 41000);
        assertThat(fuels).extracting(FuelRecord::isResetPoint).containsExactly(false, false, false, true);
        assertThat(fuels).extracting(FuelRecord::isFullTank).containsExactly(true, false, true, true);
        assertThat(fuels).extracting(FuelRecord::getFuelType)
                .containsExactly(null, FuelType.PREMIUM_GASOLINE, null, null);
        assertThat(fuels.get(2).getEnergy()).isEqualTo(Energy.ELECTRIC);
        assertThat(fuels.get(2).getKwh()).isEqualByComparingTo("12.50");
        assertThat(fuels.get(2).getLiters()).isNull();
        assertThat(fuels.get(0).getMemo()).isEqualTo("첫 주유");

        assertThat(serviceIntervalRepository.findByVehicleId(restored.getId()))
                .singleElement()
                .satisfies(interval -> {
                    assertThat(interval.getType()).isEqualTo(ServiceType.ENGINE_OIL);
                    assertThat(interval.getIntervalKm()).isEqualTo(10000);
                    assertThat(interval.getIntervalMonths()).isEqualTo(12);
                });

        assertThat(expenseRepository.findByVehicleId(restored.getId())).singleElement().satisfies(expense -> {
            assertThat(expense.getCategory()).isEqualTo(ExpenseCategory.INSURANCE);
            assertThat(expense.getAmount()).isEqualTo(4567);
            assertThat(expense.getCurrency()).isEqualTo("USD");
            assertThat(expense.getMemo()).isEqualTo("연간 보험");
        });

        assertThat(renewalRepository.findByVehicleIdOrderByDueDateAscIdAsc(restored.getId()))
                .singleElement().satisfies(renewal -> {
                    assertThat(renewal.getKind()).isEqualTo(RenewalKind.OTHER);
                    assertThat(renewal.getName()).isEqualTo("리스 만기");
                    assertThat(renewal.getDueDate()).isEqualTo(LocalDate.of(2028, 2, 29));
                    assertThat(renewal.getRepeatMonths()).isNull();
                });

        // 같은 파일을 한 번 더: 늘지 않고, 붙인 것이 없으니 "더한 차량" 도 0
        AccountRestoreResponse again = accountRestoreService.restore(target.getId(), request);
        assertThat(again.addedFuelRecords() + again.addedMaintenanceRecords() + again.addedServiceIntervals()
                + again.addedExpenses() + again.addedRenewals()).isZero();
        assertThat(again.mergedVehicles()).isZero();
        assertThat(again.skippedRecords()).isEqualTo(8);
    }

    @Test
    @DisplayName("새 계정에 넣으면 만든 종류가 주기째 생기고, 종류 목록이 빠진 파일이면 이름을 설명에 남긴다")
    void restoresCustomTypesIntoFreshAccount() throws Exception {
        User source = userRepository.save(new User("source@odolog.com", "encoded-pw", "원본"));
        Vehicle vehicle = new Vehicle(source, "12가3456", "기아", "카니발", 2020);
        vehicle.updateOdometer(41000);
        vehicleRepository.save(vehicle);
        CustomServiceType dashcam = customServiceTypeRepository.save(
                new CustomServiceType(source, "블랙박스 점검", null, 12));
        maintenanceRecordRepository.save(new MaintenanceRecord(vehicle, ServiceType.OTHER, dashcam, "메모리 교체",
                null, "KRW", null, LocalDate.of(2026, 4, 1)));

        String file = objectMapper.writeValueAsString(accountExportService.export(source.getId(), Instant.now()));
        AccountRestoreRequest full = objectMapper.readValue(file, AccountRestoreRequest.class);

        // 파일 그대로: 종류가 주기째 생기고 기록이 그 종류를 가리킴
        User fresh = userRepository.save(new User("fresh@odolog.com", "encoded-pw", "새 계정"));
        assertThat(accountRestoreService.restore(fresh.getId(), full).addedServiceTypes()).isEqualTo(1);
        Vehicle freshVehicle = vehicleRepository.findAllByOwnerId(fresh.getId()).get(0);
        assertThat(maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(freshVehicle.getId()))
                .singleElement()
                .satisfies(record -> {
                    assertThat(record.getCustomType().getName()).isEqualTo("블랙박스 점검");
                    assertThat(record.getCustomType().getIntervalMonths()).isEqualTo(12);
                    assertThat(record.getDescription()).isEqualTo("메모리 교체");
                });

        // 종류 목록이 빠진 파일(옛 화면이 보낸 모양): 이름 없는 기타가 아니라 설명에 이름
        User bare = userRepository.save(new User("bare@odolog.com", "encoded-pw", "목록 없음"));
        AccountRestoreRequest vehiclesOnly = new AccountRestoreRequest(full.vehicles());
        accountRestoreService.restore(bare.getId(), vehiclesOnly);
        Vehicle bareVehicle = vehicleRepository.findAllByOwnerId(bare.getId()).get(0);
        assertThat(maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(bareVehicle.getId()))
                .singleElement()
                .satisfies(record -> {
                    assertThat(record.getType()).isEqualTo(ServiceType.OTHER);
                    assertThat(record.getCustomType()).isNull();
                    assertThat(record.getDescription()).isEqualTo("블랙박스 점검 · 메모리 교체");
                });

        // 한 번 더 넣어도 같은 기록으로 보고 건너뜀
        AccountRestoreResponse again = accountRestoreService.restore(bare.getId(), vehiclesOnly);
        assertThat(again.addedMaintenanceRecords()).isZero();
        assertThat(again.skippedRecords()).isEqualTo(1);
    }

    @Test
    @DisplayName("새 계정에 넣고 다시 내보내면 처음 파일과 같다 — 내보내기에만 더하고 가져오기에 빠뜨린 칸이 있으면 갈린다")
    void reexportIsIdentical() throws Exception {
        User source = userRepository.save(new User("source@odolog.com", "encoded-pw", "원본"));
        Vehicle vehicle = new Vehicle(source, "12가3456", "기아", "EV6", 2024);
        vehicle.updateOdometer(41000);
        vehicle.changeColor(VehicleColor.BLUE);
        vehicle.changePowertrain(Powertrain.PLUG_IN_HYBRID);
        vehicle.changeFuelType(FuelType.DIESEL);
        vehicle.changeBodyType(BodyType.SUV);
        vehicleRepository.save(vehicle);
        // 이름 색과 직접 고른 색은 한 차에 함께 있을 수 없어 두 대로
        Vehicle painted = new Vehicle(source, "34나5678", "현대", "아반떼", 2020);
        painted.changeCustomColor("#1F8A8C");
        vehicleRepository.save(painted);
        CustomServiceType dashcam = customServiceTypeRepository.save(
                new CustomServiceType(source, "블랙박스 점검", 20000, 12));
        maintenanceRecordRepository.save(new MaintenanceRecord(vehicle, ServiceType.OTHER, dashcam, "메모", 0,
                "USD", 40000, LocalDate.of(2026, 4, 1)));
        FuelRecord fuel = new FuelRecord(vehicle, LocalDate.of(2026, 8, 1), 40500,
                new BigDecimal("40.12"), 70000, "KRW", "주유");
        fuel.changeFullTank(false);
        fuel.changeResetPoint(true);
        fuel.changeFuelType(FuelType.DIESEL);
        fuelRecordRepository.save(fuel);
        fuelRecordRepository.save(new FuelRecord(vehicle, Energy.ELECTRIC, LocalDate.of(2026, 8, 20), 40800,
                new BigDecimal("12.50"), null, "KRW", null));
        serviceIntervalRepository.save(new ServiceInterval(vehicle, ServiceType.TIRE, 30000, null));
        expenseRepository.save(new Expense(vehicle, ExpenseCategory.PARKING, 0, "KRW", LocalDate.of(2026, 3, 1), "무료"));
        renewalRepository.save(new Renewal(vehicle, RenewalKind.INSPECTION, null, LocalDate.of(2028, 2, 29), 24));

        String first = exportedVehicles(source);
        User target = userRepository.save(new User("target@odolog.com", "encoded-pw", "대상"));
        accountRestoreService.restore(target.getId(), objectMapper.readValue(
                objectMapper.writeValueAsString(accountExportService.export(source.getId(), Instant.now())),
                AccountRestoreRequest.class));

        assertThat(exportedVehicles(target)).isEqualTo(first);
        // 비어 있는 채로 같은 것이 아닌지
        assertThat(first).contains("BLUE", "#1F8A8C", "DIESEL", "PLUG_IN_HYBRID", "블랙박스 점검", "INSPECTION", "PARKING", "TIRE");
    }

    /** 차량과 만든 종류. 넣은 시각은 계정마다 달라 뺌 */
    private String exportedVehicles(User user) throws Exception {
        AccountExportResponse exported = accountExportService.export(user.getId(), Instant.now());
        return (objectMapper.writeValueAsString(exported.vehicles())
                + objectMapper.writeValueAsString(exported.customServiceTypes()))
                .replaceAll("\"createdAt\":\"[^\"]*\"", "");
    }

    @Test
    @DisplayName("기록 표에 칸을 더하면 백업에 넣을지 정해야 한다 — 말없이 빠지면 사용자가 복원한 뒤에야 안다")
    void everyColumnIsExportedOrDeliberatelyLeftOut() {
        // 어느 표에나 있는 것. 번호와 소유 관계는 새 계정에서 새로 생김
        Set<String> notData = Set.of("id", "public_id", "version", "user_id", "owner_id", "vehicle_id",
                "created_at", "updated_at",
                // 다시 보낸 요청을 알아보는 번호. 가져온 기록은 새로 만든 것
                "client_key",
                // 사진은 파일에 넣지 않음(크기). 영수증 사진과 같음
                "photo_id");
        Map<String, Set<String>> exported = Map.of(
                "vehicles", Set.of("plate_number", "manufacturer", "model_name", "model_year", "odometer", "color",
                        "custom_color", "powertrain", "fuel_type", "body_type"),
                "maintenance_records", Set.of("type", "custom_type_id", "description", "cost", "currency",
                        "service_odometer", "service_date"),
                "fuel_records", Set.of("fueled_at", "odometer", "liters", "total_cost", "currency", "memo",
                        "reset_point", "full_tank", "energy", "kwh", "fuel_type"),
                "expenses", Set.of("category", "amount", "currency", "expense_date", "memo"),
                "renewals", Set.of("kind", "name", "due_date", "repeat_months"),
                "service_intervals", Set.of("type", "interval_km", "interval_months"),
                "custom_service_types", Set.of("name", "interval_km", "interval_months"));

        exported.forEach((table, columns) -> {
            List<String> actual = jdbcTemplate.queryForList("select lower(column_name) from information_schema.columns "
                    + "where table_schema = database() and table_name = ?", String.class, table);
            assertThat(actual).as(table).isNotEmpty();
            assertThat(actual.stream().filter(column -> !notData.contains(column)))
                    .as(table).containsExactlyInAnyOrderElementsOf(columns);
        });
    }
}
