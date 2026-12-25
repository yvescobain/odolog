package com.odolog.app.garage;

import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.expense.ExpenseService;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.expense.dto.request.ExpenseRegisterRequest;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.FuelRecordService;
import com.odolog.app.fuel.dto.request.FuelRecordRegisterRequest;
import com.odolog.app.maintenance.CustomServiceTypeRepository;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.MaintenanceRecordService;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.request.MaintenanceRecordRegisterRequest;
import com.odolog.app.maintenance.dto.response.MaintenanceRecordResponse;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 답을 못 받아 다시 보낸 새 기록. 실제 DB 로
 * 이 클래스에 @Transactional 금지. 요청마다 트랜잭션이 따로여야 함
 */
@SpringBootTest
class RecordIdempotencyTest {

    private static final LocalDate DAY = LocalDate.of(2026, 1, 2);

    @Autowired
    private FuelRecordService fuelRecordService;
    @Autowired
    private MaintenanceRecordService maintenanceRecordService;
    @Autowired
    private ExpenseService expenseService;
    @Autowired
    private FuelRecordRepository fuelRecordRepository;
    @Autowired
    private MaintenanceRecordRepository maintenanceRecordRepository;
    @Autowired
    private ExpenseRepository expenseRepository;
    @Autowired
    private CustomServiceTypeRepository customServiceTypeRepository;
    @Autowired
    private VehicleRepository vehicleRepository;
    @Autowired
    private UserRepository userRepository;

    private User user;
    private Vehicle car;
    private Vehicle other;

    @BeforeEach
    void setUp() {
        user = userRepository.save(new User("again@odolog.com", "encoded-pw", "다시"));
        car = vehicleRepository.save(new Vehicle(user, "12가3456", "기아", "카니발", 2020));
        other = vehicleRepository.save(new Vehicle(user, "34나5678", "현대", "아반떼", 2021));
    }

    @AfterEach
    void tearDown() {
        expenseRepository.deleteAll();
        fuelRecordRepository.deleteAll();
        maintenanceRecordRepository.deleteAll();
        customServiceTypeRepository.deleteAll();
        vehicleRepository.deleteAll();
        userRepository.deleteAll();
    }

    private String fuel(Vehicle vehicle, int odometer, String key) {
        return fuelRecordService.register(user.getId(), vehicle.getPublicId(),
                new FuelRecordRegisterRequest(DAY, odometer, new BigDecimal("40.00"), 60000, null), key).id();
    }

    private String expense(String key) {
        return expenseService.register(user.getId(), car.getPublicId(),
                new ExpenseRegisterRequest(ExpenseCategory.TOLL, 3000, DAY, null), key).getPublicId();
    }

    private String maintenance(String key) {
        return maintenanceRecordService.register(user.getId(), car.getPublicId(),
                new MaintenanceRecordRegisterRequest(ServiceType.ENGINE_OIL, null, 50000, 1000, DAY), key).getPublicId();
    }

    @Test
    @DisplayName("같은 번호로 다시 보내면 처음 저장한 기록을 돌려주고, 번호가 다르거나 없거나 다른 차면 새 기록")
    void replaysSameKey() {
        String key = UUID.randomUUID().toString();
        String first = fuel(car, 1000, key);

        assertThat(fuel(car, 1000, key)).isEqualTo(first);
        assertThat(fuelRecordRepository.count()).isEqualTo(1);
        // 다시 온 요청이 주행거리를 올리지도 않음
        assertThat(fuel(car, 9000, key)).isEqualTo(first);
        assertThat(vehicleRepository.findById(car.getId()).orElseThrow().getOdometer()).isEqualTo(1000);

        assertThat(fuel(other, 1000, key)).isNotEqualTo(first);
        fuel(car, 1000, UUID.randomUUID().toString());
        fuel(car, 1000, null);
        fuel(car, 1000, null);
        assertThat(fuelRecordRepository.count()).isEqualTo(5);
    }

    @Test
    @DisplayName("만든 종류의 정비도 다시 보낸 답에 종류 이름이 실린다")
    void replaysCustomType() {
        CustomServiceType type = customServiceTypeRepository.save(new CustomServiceType(user, "하부 세차", null, 6));
        MaintenanceRecordRegisterRequest request = new MaintenanceRecordRegisterRequest(
                ServiceType.OTHER, type.getPublicId(), null, null, null, DAY);
        String key = UUID.randomUUID().toString();
        maintenanceRecordService.register(user.getId(), car.getPublicId(), request, key);

        MaintenanceRecordResponse again = MaintenanceRecordResponse.from(
                maintenanceRecordService.register(user.getId(), car.getPublicId(), request, key));
        assertThat(again.toString()).contains("하부 세차");
        assertThat(maintenanceRecordRepository.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("앞의 요청이 아직 저장 중일 때 겹쳐 와도 한 건이고, 모두 같은 기록을 받는다")
    void concurrentRetries() throws Exception {
        assertThat(together(key -> fuel(car, 1000, key))).hasSize(1);
        assertThat(together(this::maintenance)).hasSize(1);
        assertThat(together(this::expense)).hasSize(1);

        assertThat(fuelRecordRepository.count()).isEqualTo(1);
        assertThat(maintenanceRecordRepository.count()).isEqualTo(1);
        assertThat(expenseRepository.count()).isEqualTo(1);
    }

    private interface Save {
        String with(String key);
    }

    /** 여섯 요청을 같은 번호로 한꺼번에. 돌려받은 기록 id 들 */
    private static Set<String> together(Save save) throws Exception {
        String key = UUID.randomUUID().toString();
        ExecutorService pool = Executors.newFixedThreadPool(6);
        CountDownLatch go = new CountDownLatch(1);
        try {
            List<Future<String>> results = new ArrayList<>();
            for (int i = 0; i < 6; i++) {
                Callable<String> task = () -> {
                    go.await();
                    return save.with(key);
                };
                results.add(pool.submit(task));
            }
            go.countDown();
            Set<String> ids = new HashSet<>();
            for (Future<String> result : results) {
                ids.add(result.get(30, TimeUnit.SECONDS));
            }
            return ids;
        } finally {
            pool.shutdownNow();
        }
    }
}
