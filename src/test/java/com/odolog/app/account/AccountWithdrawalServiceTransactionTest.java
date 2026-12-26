package com.odolog.app.account;

import com.odolog.app.account.dto.request.WithdrawRequest;
import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceInterval;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.CustomServiceTypeRepository;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.photo.RecordPhotoRepository;
import com.odolog.app.photo.domain.RecordPhoto;
import com.odolog.app.renewal.RenewalRepository;
import com.odolog.app.renewal.domain.Renewal;
import com.odolog.app.renewal.domain.RenewalKind;
import com.odolog.app.user.EmailChangeTokenRepository;
import com.odolog.app.user.PasswordResetTokenRepository;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.EmailChangeToken;
import com.odolog.app.user.domain.PasswordResetToken;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

/**
 * 탈퇴를 실제 DB 로. 자식 테이블이 전부 찬 계정
 * Mockito 의 InOrder 는 순서만 보고 FK 는 못 봄. 새 자식 테이블이 생기면 childTablesAreAllCovered 가 실패
 * 이 클래스에 @Transactional 금지. 서비스 설정이 무시됨
 */
@SpringBootTest
class AccountWithdrawalServiceTransactionTest {

    @Autowired
    private AccountWithdrawalService accountWithdrawalService;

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

    @Autowired
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Autowired
    private RecordPhotoRepository recordPhotoRepository;

    @Autowired
    private EmailChangeTokenRepository emailChangeTokenRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    // UserServiceTransactionTest 와 같은 덮어쓰기라 스프링 컨텍스트를 같이 씀
    @MockitoSpyBean
    private PasswordEncoder passwordEncoder;

    @AfterEach
    void tearDown() {
        recordPhotoRepository.deleteAllInBatch();
        // 실패했을 때의 잔여분. 자식 먼저
        passwordResetTokenRepository.deleteAll();
        emailChangeTokenRepository.deleteAll();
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
    @DisplayName("기록·주기·재설정 토큰이 모두 있는 계정도 FK 에 막히지 않고 전부 지워진다")
    void withdrawsFullyPopulatedAccount() {
        User user = userRepository.save(new User("withdraw@odolog.com",
                new BCryptPasswordEncoder().encode("password1234"), "탈퇴자"));
        Vehicle vehicle = vehicleRepository.save(new Vehicle(user, "12가3456", "기아", "카니발", 2020));
        MaintenanceRecord oil = maintenanceRecordRepository.save(new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL,
                null, 80000, "KRW", 30000, LocalDate.of(2026, 5, 1)));
        serviceIntervalRepository.save(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 10000, 12));
        FuelRecord fuel = fuelRecordRepository.save(new FuelRecord(vehicle, LocalDate.of(2026, 5, 2), 30100,
                new BigDecimal("50.00"), 90000, "KRW", null));
        Expense insurance = expenseRepository.save(new Expense(vehicle, ExpenseCategory.INSURANCE, 900000, "KRW",
                LocalDate.of(2026, 5, 3), null));
        // 사진은 기록과 차량을 함께 가리킴. 기록을 지울 때 DB 가 따라 지워야 차량 DELETE 가 FK 에 막히지 않음
        byte[] jpeg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
        recordPhotoRepository.saveAll(List.of(RecordPhoto.of(oil, jpeg), RecordPhoto.of(fuel, jpeg),
                RecordPhoto.of(insurance, jpeg)));
        renewalRepository.save(new Renewal(vehicle, RenewalKind.INSURANCE, null, LocalDate.of(2027, 5, 3), 12));
        // 만든 종류는 사용자를, 기록은 그 종류를 가리킴. 지우는 순서가 둘 다 맞아야 함
        CustomServiceType dashcam = customServiceTypeRepository.save(
                new CustomServiceType(user, "블랙박스 점검", null, 12));
        maintenanceRecordRepository.save(new MaintenanceRecord(vehicle, ServiceType.OTHER, dashcam,
                null, null, "KRW", null, LocalDate.of(2026, 5, 4)));
        passwordResetTokenRepository.save(new PasswordResetToken(user, "a".repeat(64),
                LocalDateTime.now().plusMinutes(30)));
        emailChangeTokenRepository.save(new EmailChangeToken(user, "next@odolog.com", "b".repeat(64),
                LocalDateTime.now().plusHours(24)));

        accountWithdrawalService.withdraw(user.getId(), new WithdrawRequest("password1234"));

        assertThat(userRepository.count()).isZero();
        assertThat(vehicleRepository.count()).isZero();
        assertThat(maintenanceRecordRepository.count()).isZero();
        assertThat(serviceIntervalRepository.count()).isZero();
        assertThat(fuelRecordRepository.count()).isZero();
        assertThat(expenseRepository.count()).isZero();
        assertThat(renewalRepository.count()).isZero();
        assertThat(customServiceTypeRepository.count()).isZero();
        assertThat(passwordResetTokenRepository.count()).isZero();
        assertThat(emailChangeTokenRepository.count()).isZero();
        assertThat(recordPhotoRepository.count()).isZero();
    }

    @Test
    @DisplayName("탈퇴의 비밀번호 확인(BCrypt)은 트랜잭션 밖이다 — 사용자 행 잠금을 쥔 채 돌지 않게")
    void verifiesPasswordOutsideTransaction() {
        User user = userRepository.save(new User("bcrypt@odolog.com",
                new BCryptPasswordEncoder().encode("password1234"), "탈퇴자"));
        List<Boolean> inTransaction = new ArrayList<>();
        doAnswer(invocation -> {
            inTransaction.add(TransactionSynchronizationManager.isActualTransactionActive());
            return invocation.callRealMethod();
        }).when(passwordEncoder).matches(any(), any());

        accountWithdrawalService.withdraw(user.getId(), new WithdrawRequest("password1234"));

        assertThat(inTransaction).containsExactly(false);
        assertThat(userRepository.count()).isZero();
    }

    @Test
    @DisplayName("사용자·차량을 가리키는 자식 테이블은 위 탈퇴 테스트가 채우는 아홉과 DB 가 함께 지우는 다섯(공유 셋·외부 로그인·내 차 사진)뿐이다 — 새 표가 생기면 탈퇴와 위 테스트에 더할 것")
    void childTablesAreAllCovered() {
        List<String> children = jdbcTemplate.queryForList("""
                SELECT CONCAT(TABLE_NAME, ' -> ', REFERENCED_TABLE_NAME)
                FROM information_schema.KEY_COLUMN_USAGE
                WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IN ('users', 'vehicles')
                  AND TABLE_NAME <> 'vehicles'
                """, String.class);

        assertThat(children).containsExactlyInAnyOrder(
                "password_reset_tokens -> users",
                "email_change_tokens -> users",
                "maintenance_records -> vehicles",
                "service_intervals -> vehicles",
                "fuel_records -> vehicles",
                "expenses -> vehicles",
                "renewals -> vehicles",
                "custom_service_types -> users",
                "record_photos -> vehicles",
                // ON DELETE CASCADE. VehicleShareFlowTest 가 탈퇴·차량 삭제로 지워지는 것을 봄
                "vehicle_members -> vehicles",
                // ON DELETE CASCADE. VehiclePhotoServiceTransactionTest 가 봄
                "vehicle_photos -> vehicles",
                "vehicle_members -> users",
                "vehicle_invitations -> vehicles",
                // ON DELETE CASCADE. SocialAccountRepositoryTest 가 봄
                "social_accounts -> users");
    }
}
