package com.odolog.app.user;

import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import com.odolog.app.user.domain.CompanionColor;
import com.odolog.app.user.domain.CompanionShape;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.UnitSystem;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.ChangePasswordRequest;
import com.odolog.app.user.dto.request.LoginRequest;
import com.odolog.app.user.dto.request.UpdateProfileRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Mock
    private EmailChangeTokenRepository emailChangeTokenRepository;

    @Mock
    private LoginAttemptLimiter loginAttemptLimiter;

    /** 콜백을 그냥 실행하는 가짜. 트랜잭션 자체는 *TransactionTest 들이 봄 */
    @Mock
    private PlatformTransactionManager transactionManager;

    private UserService userService;

    @BeforeEach
    void setUp() {
        userService = new UserService(userRepository, passwordResetTokenRepository, emailChangeTokenRepository, loginAttemptLimiter,
                new BCryptPasswordEncoder(), transactionManager);
    }

    @Test
    @DisplayName("새 비밀번호가 현재와 같으면 막는다 — '바꿨다' 는 안내만 뜨고 아무것도 안 바뀐다")
    void rejectsUnchangedPassword() {
        User user = new User("me@odolog.com", new BCryptPasswordEncoder().encode("password1234"),
                "나");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.changePassword(1L,
                new ChangePasswordRequest("password1234", "password1234")))
                .isInstanceOf(InvalidRequestException.class);
        // 거절은 잠그기 전에
        verify(userRepository, never()).findLockedById(any());
    }

    @Test
    @DisplayName("로그인 시도는 login: 접두사 키로 센다 — 이메일 칸에 다른 용도의 키를 넣어 남을 잠그지 못하게")
    void loginUsesItsOwnLimiterKey() {
        when(userRepository.findByEmail("password-check:1")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> userService.login(new LoginRequest("password-check:1", "x"), "127.0.0.1"))
                .isInstanceOf(AuthenticationFailedException.class);

        // 비밀번호 확인 키(password-check:1)와 겹치지 않음
        // 이메일 + IP 짝 키와 계정 전체 키 둘 다 login: 접두사(짝 키는 limiter 가 이 키에 IP 를 붙임)
        verify(loginAttemptLimiter).acquirePaired(eq("login:password-check:1"), eq("127.0.0.1"),
                eq(ErrorCode.TOO_MANY_LOGIN_ATTEMPTS), any());
        verify(loginAttemptLimiter, never()).acquire(eq("password-check:1"), any(), any());
    }

    @Test
    @DisplayName("로그인 성공")
    void loginSuccess() {
        String encoded = new BCryptPasswordEncoder().encode("password1234");
        User user = new User("test@odolog.com", encoded, "닉네임");
        when(userRepository.findByEmail("test@odolog.com")).thenReturn(Optional.of(user));

        User result = userService.login(new LoginRequest("test@odolog.com", "password1234"), "127.0.0.1");

        assertThat(result).isEqualTo(user);
    }

    @Test
    @DisplayName("존재하지 않는 이메일로 로그인하면 인증 실패")
    void loginEmailNotFound() {
        when(userRepository.findByEmail("nobody@odolog.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> userService.login(new LoginRequest("nobody@odolog.com", "password1234"), "127.0.0.1"))
                .isInstanceOf(AuthenticationFailedException.class);
    }

    @Test
    @DisplayName("비밀번호가 틀리면 인증 실패")
    void loginWrongPassword() {
        String encoded = new BCryptPasswordEncoder().encode("password1234");
        User user = new User("test@odolog.com", encoded, "닉네임");
        when(userRepository.findByEmail("test@odolog.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.login(new LoginRequest("test@odolog.com", "wrongpassword"), "127.0.0.1"))
                .isInstanceOf(AuthenticationFailedException.class);
    }

    @Test
    @DisplayName("닉네임만 보내면 설정은 그대로 유지된다")
    void updateProfilePartial() {
        User user = new User("test@odolog.com", "encoded", "기존닉네임");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        User result = userService.updateProfile(1L, new UpdateProfileRequest("새닉네임", null, null, null, null));

        assertThat(result.getNickname()).isEqualTo("새닉네임");
        assertThat(result.getTimeZone()).isEqualTo("Asia/Seoul");
    }

    @Test
    @DisplayName("설정만 보내면 설정만 바뀌고 닉네임은 그대로")
    void updateProfileSettingsOnly() {
        User user = new User("test@odolog.com", "encoded", "닉네임");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        User result = userService.updateProfile(1L, new UpdateProfileRequest(
                null, Language.EN, "America/New_York", "USD", UnitSystem.MPG_US));

        assertThat(result.getLanguage()).isEqualTo(Language.EN);
        assertThat(result.getTimeZone()).isEqualTo("America/New_York");
        assertThat(result.getCurrency()).isEqualTo("USD");
        assertThat(result.getUnitSystem()).isEqualTo(UnitSystem.MPG_US);
        assertThat(result.getNickname()).isEqualTo("닉네임");
    }

    @Test
    @DisplayName("캐릭터는 보낸 칸만 바뀌고, 숨겨도 고른 색은 남는다")
    void companionPartialUpdate() {
        User user = new User("test@odolog.com", "encoded", "닉네임");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        assertThat(user.getCompanionShape()).isEqualTo(CompanionShape.DROP);
        assertThat(user.getCompanionColor()).isEqualTo(CompanionColor.AUTO);

        userService.updateProfile(1L,
                new UpdateProfileRequest(null, null, null, null, null, null, CompanionShape.CAT, CompanionColor.RED));
        userService.updateProfile(1L,
                new UpdateProfileRequest(null, null, null, null, null, null, CompanionShape.NONE, null));

        assertThat(user.getCompanionShape()).isEqualTo(CompanionShape.NONE);
        assertThat(user.getCompanionColor()).isEqualTo(CompanionColor.RED);
        assertThat(user.getNickname()).isEqualTo("닉네임");
    }

    @Test
    @DisplayName("알림을 켜면 수신 거부 토큰이 생기고, 껐다 다시 켜도 같은 토큰이다 — 보낸 메일의 링크가 계속 듣게")
    void reminderEmailToggleKeepsToken() {
        User user = new User("test@odolog.com", "encoded", "닉네임");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        userService.updateProfile(1L, new UpdateProfileRequest(null, null, null, null, null, true));
        String token = user.getReminderToken();
        userService.updateProfile(1L, new UpdateProfileRequest(null, null, null, null, null, false));
        assertThat(user.isReminderEmail()).isFalse();
        userService.updateProfile(1L, new UpdateProfileRequest(null, null, null, null, null, true));

        assertThat(user.isReminderEmail()).isTrue();
        assertThat(token).hasSize(43);
        assertThat(user.getReminderToken()).isEqualTo(token);
    }

    @Test
    @DisplayName("현재 비밀번호가 맞으면 새 비밀번호가 암호화되어 저장된다")
    void changePasswordSuccess() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        User user = new User("test@odolog.com", encoder.encode("oldpassword"), "닉네임");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));

        userService.changePassword(1L, new ChangePasswordRequest("oldpassword", "newpassword1234"));

        assertThat(user.getPassword()).isNotEqualTo("newpassword1234");
        assertThat(encoder.matches("newpassword1234", user.getPassword())).isTrue();
        assertThat(encoder.matches("oldpassword", user.getPassword())).isFalse();
        // 발급돼 있던 재설정 링크도 폐기
        verify(passwordResetTokenRepository).deleteByUserId(1L);
    }

    @Test
    @DisplayName("새 비밀번호가 흔하면 400 이고 그대로다")
    void changePasswordRejectsCommon() {
        String original = new BCryptPasswordEncoder().encode("oldpassword");
        User user = new User("test@odolog.com", original, "닉네임");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.changePassword(1L,
                new ChangePasswordRequest("oldpassword", "qwer1234!")))
                .isInstanceOfSatisfying(InvalidRequestException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.COMMON_PASSWORD));

        assertThat(user.getPassword()).isEqualTo(original);
        verify(userRepository, never()).findLockedById(any());
    }

    @Test
    @DisplayName("현재 비밀번호가 틀리면 401이고 비밀번호는 그대로다")
    void changePasswordWrongCurrentFails() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        String original = encoder.encode("oldpassword");
        User user = new User("test@odolog.com", original, "닉네임");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.changePassword(1L,
                new ChangePasswordRequest("wrongpassword", "newpassword1234")))
                .isInstanceOf(AuthenticationFailedException.class);

        assertThat(user.getPassword()).isEqualTo(original);
        // 시도는 사용자 단위로 집계, 틀렸으니 지우지 않음
        verify(loginAttemptLimiter).acquire(eq("password-check:1"), eq(ErrorCode.TOO_MANY_PASSWORD_ATTEMPTS), any());
        verify(loginAttemptLimiter, never()).recordSuccess("password-check:1");
    }

    @Test
    @DisplayName("맞춰 보는 사이 비밀번호가 바뀌었으면 잠근 뒤 401 — 재설정이 막 끝난 비밀번호를 옛 비밀번호로 덮어쓰지 않게")
    void changePasswordRejectsWhenChangedMeanwhile() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        User seen = new User("test@odolog.com", encoder.encode("oldpassword"), "닉네임");
        // 잠근 뒤 읽은 행은 이미 재설정된 비밀번호
        User locked = new User("test@odolog.com", encoder.encode("resetpassword"), "닉네임");
        when(userRepository.findById(1L)).thenReturn(Optional.of(seen));
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(locked));

        assertThatThrownBy(() -> userService.changePassword(1L,
                new ChangePasswordRequest("oldpassword", "newpassword1234")))
                .isInstanceOf(AuthenticationFailedException.class);
        assertThat(encoder.matches("resetpassword", locked.getPassword())).isTrue();
        verify(passwordResetTokenRepository, never()).deleteByUserId(any());
    }

    @Test
    @DisplayName("비밀번호 확인이 잠겨 있으면 맞는 비밀번호도 429 — 훔친 세션의 무제한 대입 방지")
    void verifyPasswordLocked() {
        doThrow(new TooManyRequestsException(ErrorCode.TOO_MANY_PASSWORD_ATTEMPTS, "잠김", 10))
                .when(loginAttemptLimiter)
                .acquire(eq("password-check:1"), eq(ErrorCode.TOO_MANY_PASSWORD_ATTEMPTS), any());

        assertThatThrownBy(() -> userService.verifyPassword(1L, "oldpassword"))
                .isInstanceOf(TooManyRequestsException.class);

        // 잠긴 동안은 비밀번호 비교까지 가지 않음
        verify(userRepository, never()).findById(any());
    }

    @Test
    @DisplayName("없는 이메일도 있는 이메일과 비슷한 시간이 걸린다 — 응답 시간으로 가입 여부를 알 수 없게")
    void unknownEmailTakesAsLongAsWrongPassword() {
        User user = new User("test@odolog.com", new BCryptPasswordEncoder().encode("password1234"), "나");
        when(userRepository.findByEmail("test@odolog.com")).thenReturn(Optional.of(user));
        when(userRepository.findByEmail("nobody@odolog.com")).thenReturn(Optional.empty());

        long wrongPassword = fastestLogin("test@odolog.com");
        long unknownEmail = fastestLogin("nobody@odolog.com");

        // BCrypt 생략 시 수백 배 차이. 절반 기준은 부하가 있어도 여유
        assertThat(unknownEmail).isGreaterThan(wrongPassword / 2);
    }

    /** 5회 중 최솟값(ns). 평균은 GC·JIT 에 흔들림 */
    private long fastestLogin(String email) {
        long fastest = Long.MAX_VALUE;
        for (int i = 0; i < 5; i++) {
            long start = System.nanoTime();
            try {
                userService.login(new LoginRequest(email, "wrongpassword"), "127.0.0.1");
            } catch (AuthenticationFailedException expected) {
                // 둘 다 실패가 정상. 시간만 측정
            }
            fastest = Math.min(fastest, System.nanoTime() - start);
        }
        return fastest;
    }

    @Test
    @DisplayName("남의 주소로 한 곳에서 열 번 틀려도 그 사람은 다른 곳에서 로그인된다 — 잠기는 건 그 IP 의 짝뿐")
    void failuresFromOneIpDoNotLockTheAccountElsewhere() {
        LoginAttemptLimiter realLimiter = new LoginAttemptLimiter(10);
        UserService service = new UserService(userRepository, passwordResetTokenRepository, emailChangeTokenRepository, realLimiter,
                new BCryptPasswordEncoder(4), transactionManager);
        User victim = new User("victim@odolog.com", new BCryptPasswordEncoder(4).encode("password1234"), "피해자");
        when(userRepository.findByEmail("victim@odolog.com")).thenReturn(Optional.of(victim));

        for (int i = 0; i < 10; i++) {
            assertThatThrownBy(() -> service.login(new LoginRequest("victim@odolog.com", "wrong"), "10.0.0.66"))
                    .isInstanceOf(AuthenticationFailedException.class);
        }
        // 공격한 곳은 잠김
        assertThatThrownBy(() -> service.login(new LoginRequest("victim@odolog.com", "password1234"), "10.0.0.66"))
                .isInstanceOf(TooManyRequestsException.class);

        // 본인은 다른 곳에서 그대로
        assertThat(service.login(new LoginRequest("victim@odolog.com", "password1234"), "192.168.0.7")).isSameAs(victim);
    }

    @Test
    @DisplayName("맞는 비밀번호는 틀린 횟수를 지운다 — 며칠에 걸친 오타가 쌓여 잠기지 않게")
    void successClearsAttempts() {
        User user = new User("test@odolog.com", new BCryptPasswordEncoder().encode("password1234"), "닉네임");
        when(userRepository.findByEmail("test@odolog.com")).thenReturn(Optional.of(user));
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        userService.login(new LoginRequest("test@odolog.com", "password1234"), "127.0.0.1");
        userService.verifyPassword(1L, "password1234");

        verify(loginAttemptLimiter).recordSuccess("login:test@odolog.com");
        verify(loginAttemptLimiter).recordSuccess(LoginAttemptLimiter.pair("login:test@odolog.com", "127.0.0.1"));
        verify(loginAttemptLimiter).recordSuccess("password-check:1");
    }
}
