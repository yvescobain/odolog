package com.odolog.app.user;

import com.odolog.app.user.domain.PasswordResetToken;
import com.odolog.app.user.domain.SignUpToken;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.ChangePasswordRequest;
import com.odolog.app.user.dto.request.LoginRequest;
import com.odolog.app.user.dto.request.PasswordResetConfirmRequest;
import com.odolog.app.user.dto.request.SignUpRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

/**
 * BCrypt 가 트랜잭션 밖에서 도는지. 안에서 돌면 수십 ms 동안 커넥션(풀 10)·사용자 행 잠금을 쥠
 * Mockito 단위 테스트는 스프링 프록시를 안 거쳐 @Transactional 이 적용되지 않아 여기서 봄
 * 이 클래스에 @Transactional 금지. 서비스 설정이 무시됨
 */
@SpringBootTest
class UserServiceTransactionTest {

    @Autowired
    private UserService userService;

    @Autowired
    private PasswordResetService passwordResetService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Autowired
    private SignUpService signUpService;

    @Autowired
    private SignUpTokenRepository signUpTokenRepository;

    @MockitoSpyBean
    private PasswordEncoder passwordEncoder;

    /** BCrypt 를 부를 때마다 그 순간 트랜잭션이 열려 있었는지 */
    private final List<Boolean> inTransaction = new ArrayList<>();

    @BeforeEach
    void recordTransactionAtBcrypt() {
        doAnswer(invocation -> {
            inTransaction.add(TransactionSynchronizationManager.isActualTransactionActive());
            return invocation.callRealMethod();
        }).when(passwordEncoder).encode(any());
        doAnswer(invocation -> {
            inTransaction.add(TransactionSynchronizationManager.isActualTransactionActive());
            return invocation.callRealMethod();
        }).when(passwordEncoder).matches(any(), any());
    }

    @AfterEach
    void tearDown() {
        signUpTokenRepository.deleteAll();
        passwordResetTokenRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    @DisplayName("가입 완료의 BCrypt 는 트랜잭션 밖이다")
    void signUpHashesOutsideTransaction() throws Exception {
        signUpTokenRepository.save(new SignUpToken("signup@odolog.com", sha256("raw-token"), LocalDateTime.now().plusHours(1)));

        signUpService.complete(new SignUpRequest("raw-token", "garage-2741", "가입자", null, null, null, null));

        assertThat(inTransaction).containsExactly(false);
        assertThat(userRepository.findByEmail("signup@odolog.com")).isPresent();
        // 쓴 링크는 지움
        assertThat(signUpTokenRepository.count()).isZero();
    }

    @Test
    @DisplayName("비밀번호 변경의 BCrypt 셋은 트랜잭션 밖이다")
    void changePasswordHashesOutsideTransaction() {
        User user = saveUser("change@odolog.com", "변경자");
        inTransaction.clear();

        userService.changePassword(user.getId(), new ChangePasswordRequest("password1234", "newpassword1234"));

        assertThat(inTransaction).containsExactly(false, false, false);
    }

    @Test
    @DisplayName("로그인의 BCrypt 는 트랜잭션 밖이다")
    void loginMatchesOutsideTransaction() {
        saveUser("login@odolog.com", "로그인");
        inTransaction.clear();

        userService.login(new LoginRequest("login@odolog.com", "password1234"), "127.0.0.1");

        assertThat(inTransaction).containsExactly(false);
    }

    @Test
    @DisplayName("재설정 확정의 BCrypt 는 트랜잭션 밖이다")
    void resetConfirmHashesOutsideTransaction() throws Exception {
        User user = saveUser("reset@odolog.com", "재설정");
        passwordResetTokenRepository.save(new PasswordResetToken(user, sha256("raw-token"), LocalDateTime.now().plusMinutes(10)));
        inTransaction.clear();

        passwordResetService.confirm(new PasswordResetConfirmRequest("raw-token", "newpassword1234"));

        assertThat(inTransaction).containsExactly(false);
    }

    /** 가입은 메일 링크를 거쳐서라 준비 단계는 바로 저장. BCrypt 기록은 지움 */
    private User saveUser(String email, String nickname) {
        User user = userRepository.save(new User(email, passwordEncoder.encode("password1234"), nickname));
        inTransaction.clear();
        return user;
    }

    private static String sha256(String raw) throws Exception {
        return HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8)));
    }
}
