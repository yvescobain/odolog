package com.odolog.app.user;

import static org.mockito.Mockito.times;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.dao.CannotAcquireLockException;
import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import com.odolog.app.user.domain.CompanionColor;
import com.odolog.app.user.domain.CompanionShape;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.SignUpToken;
import com.odolog.app.user.domain.UnitSystem;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.SignUpRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.atMostOnce;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SignUpServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private SignUpTokenRepository tokenRepository;

    @Mock
    private SignUpMailer mailer;

    @Mock
    private LoginAttemptLimiter rateLimiter;

    /** 콜백을 그냥 실행하는 가짜. 트랜잭션 자체는 UserServiceTransactionTest 가 봄 */
    @Mock
    private PlatformTransactionManager transactionManager;

    /** 다른 스레드 대신 넘겨받은 작업을 모아 두는 실행기 */
    private final List<Runnable> scheduled = new ArrayList<>();

    private final PasswordEncoder passwordEncoder = spy(new BCryptPasswordEncoder());

    private SignUpService service;

    private static final Instant FIXED = Instant.parse("2026-12-13T00:00:00Z");
    private static final LocalDateTime NOW = LocalDateTime.ofInstant(FIXED, ZoneOffset.UTC);
    private static final String TOKEN = "raw-token";

    @BeforeEach
    void setUp() {
        service = new SignUpService(userRepository, tokenRepository, mailer, rateLimiter, scheduled::add,
                transactionManager, passwordEncoder, Clock.fixed(FIXED, ZoneOffset.UTC));
    }

    // 링크 요청

    @Test
    @DisplayName("요청 스레드는 횟수만 센다 — 조회·저장·메일은 실행기로 넘겨 가입 여부와 무관하게 같은 응답 시간")
    void requestOnlyCountsOnCallerThread() {
        service.request("new@odolog.com", Language.EN, "10.0.0.1");

        verify(rateLimiter).acquirePaired(eq("signup:new@odolog.com"), eq("10.0.0.1"),
                eq(ErrorCode.TOO_MANY_SIGNUP_ATTEMPTS), any());
        verifyNoInteractions(userRepository, tokenRepository);
        // 하루 한도만 물음. 메일은 없음
        verify(mailer, atMostOnce()).requireCapacity();
        verifyNoMoreInteractions(mailer);
        assertThat(scheduled).hasSize(1);
    }

    @Test
    @DisplayName("주소 쪽 한도에 걸리면 429 이고 발급을 맡기지 않는다")
    void requestLimited() {
        doThrow(new TooManyRequestsException(ErrorCode.TOO_MANY_SIGNUP_ATTEMPTS, "잠김", 10))
                .when(rateLimiter).acquirePaired(any(), any(), any(), any());

        assertThatThrownBy(() -> service.request("new@odolog.com", null, "10.0.0.1"))
                .isInstanceOf(TooManyRequestsException.class);
        assertThat(scheduled).isEmpty();
    }

    @Test
    @DisplayName("대기 작업이 상한에 닿으면 조용히 버린다 — 응답은 그대로 204")
    void requestDropsWhenQueueFull() {
        for (int i = 0; i < SignUpService.MAX_PENDING + 5; i++) {
            service.request("a" + i + "@odolog.com", null, "10.0.0.1");
        }

        assertThat(scheduled).hasSize(SignUpService.MAX_PENDING);
    }

    @Test
    @DisplayName("새 주소면 옛 링크를 지우고 해시만 저장한 뒤 원본 토큰을 메일로 보낸다")
    void issueForNewAddress() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());

        service.issue("new@odolog.com", Language.EN);

        verify(tokenRepository).deleteByEmail("new@odolog.com");
        ArgumentCaptor<SignUpToken> saved = ArgumentCaptor.forClass(SignUpToken.class);
        verify(tokenRepository).save(saved.capture());
        ArgumentCaptor<String> mailed = ArgumentCaptor.forClass(String.class);
        verify(mailer).sendVerification(eq("new@odolog.com"), mailed.capture(), eq(SignUpService.VALID_HOURS), eq(Language.EN));

        assertThat(saved.getValue().getEmail()).isEqualTo("new@odolog.com");
        assertThat(saved.getValue().getExpiresAt()).isEqualTo(NOW.plusHours(SignUpService.VALID_HOURS));
        // DB 에는 원본이 아니라 해시
        assertThat(saved.getValue().getTokenHash()).isEqualTo(LinkToken.hash(mailed.getValue()));
        assertThat(saved.getValue().getTokenHash()).isNotEqualTo(mailed.getValue());
    }

    @Test
    @DisplayName("이미 가입된 주소면 링크를 만들지 않고 그 계정의 언어로 안내 메일만 보낸다")
    void issueForExistingAddress() {
        User existing = new User("me@odolog.com", "hash", "나");
        existing.changeLanguage(Language.EN);
        when(userRepository.findByEmail("me@odolog.com")).thenReturn(Optional.of(existing));

        service.issue("me@odolog.com", Language.KO);

        verify(mailer).sendAlreadyRegistered("me@odolog.com", Language.EN);
        verify(mailer, never()).sendVerification(anyString(), anyString(), anyInt(), any());
        verify(tokenRepository, never()).save(any());
    }

    // 가입 완료

    @Test
    @DisplayName("링크의 주소로 계정을 만들고 비밀번호는 암호화해 저장한다, 설정도 보낸 대로")
    void completeCreatesUser() {
        givenUsableToken("new@odolog.com");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User saved = service.complete(new SignUpRequest(TOKEN, "garage-2741", "  닉네임 ",
                Language.EN, "America/Chicago", "USD", UnitSystem.MPG_US, CompanionShape.CAT, CompanionColor.ORANGE));

        assertThat(saved.getCompanionShape()).isEqualTo(CompanionShape.CAT);
        assertThat(saved.getCompanionColor()).isEqualTo(CompanionColor.ORANGE);
        assertThat(saved.getEmail()).isEqualTo("new@odolog.com");
        assertThat(saved.getNickname()).isEqualTo("닉네임");
        assertThat(new BCryptPasswordEncoder().matches("garage-2741", saved.getPassword())).isTrue();
        assertThat(saved.getLanguage()).isEqualTo(Language.EN);
        assertThat(saved.getTimeZone()).isEqualTo("America/Chicago");
        assertThat(saved.getCurrency()).isEqualTo("USD");
        assertThat(saved.getUnitSystem()).isEqualTo(UnitSystem.MPG_US);
        // 그 주소의 링크 전부 폐기. 같은 링크로 두 번 가입하지 못하게
        verify(tokenRepository).deleteByEmail("new@odolog.com");
    }

    @Test
    @DisplayName("쓸 수 없는 링크면 401 이고 BCrypt 까지 가지 않는다 — 리미터 없는 경로라 BCrypt 를 끝없이 돌리지 못하게")
    void completeInvalidLinkSkipsBcrypt() {
        when(tokenRepository.findUsableEmail(LinkToken.hash(TOKEN), NOW)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.complete(new SignUpRequest(TOKEN, "garage-2741", "닉네임",
                null, null, null, null)))
                .isInstanceOfSatisfying(AuthenticationFailedException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.SIGNUP_LINK_INVALID));

        verify(passwordEncoder, never()).encode(any());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("기다리는 사이 같은 링크로 가입이 끝났으면 401 — 계정은 하나")
    void completeTokenUsedWhileWaiting() {
        when(tokenRepository.findUsableEmail(LinkToken.hash(TOKEN), NOW)).thenReturn(Optional.of("new@odolog.com"));
        when(tokenRepository.findByTokenHash(LinkToken.hash(TOKEN))).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.complete(new SignUpRequest(TOKEN, "garage-2741", "닉네임",
                null, null, null, null)))
                .isInstanceOf(AuthenticationFailedException.class);
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("그 사이 다른 링크로 가입을 마친 주소면 409")
    void completeAlreadyRegistered() {
        givenUsableToken("new@odolog.com");
        when(userRepository.existsByEmail("new@odolog.com")).thenReturn(true);

        assertThatThrownBy(() -> service.complete(new SignUpRequest(TOKEN, "garage-2741", "닉네임",
                null, null, null, null)))
                .isInstanceOf(ConflictException.class);
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("흔한 비밀번호는 BCrypt 전에 400 — 링크는 남아 다른 비밀번호로 다시 가입할 수 있다")
    void completeRejectsCommonPassword() {
        when(tokenRepository.findUsableEmail(LinkToken.hash(TOKEN), NOW)).thenReturn(Optional.of("new@odolog.com"));

        assertThatThrownBy(() -> service.complete(new SignUpRequest(TOKEN, "password1234", "닉네임",
                null, null, null, null)))
                .isInstanceOfSatisfying(InvalidRequestException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.COMMON_PASSWORD));

        verify(passwordEncoder, never()).encode(any());
        verify(tokenRepository, never()).deleteByEmail(any());
    }

    @Test
    @DisplayName("없는 통화·전각 공백 닉네임은 400 이고 BCrypt·저장 전에 거른다")
    void completeRejectsBadInputBeforeBcrypt() {
        when(tokenRepository.findUsableEmail(LinkToken.hash(TOKEN), NOW)).thenReturn(Optional.of("new@odolog.com"));

        assertThatThrownBy(() -> service.complete(new SignUpRequest(TOKEN, "garage-2741", "닉네임",
                null, null, "XYZ", null)))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.complete(new SignUpRequest(TOKEN, "garage-2741", "　",
                null, null, null, null)))
                .isInstanceOf(InvalidRequestException.class);

        verify(passwordEncoder, never()).encode(any());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("기기가 시간대를 못 읽어 Etc/Unknown 을 보내도 가입된다")
    void completeWithUnknownTimeZone() {
        givenUsableToken("new@odolog.com");
        when(userRepository.save(any(User.class))).thenAnswer(call -> call.getArgument(0));

        User saved = service.complete(new SignUpRequest(TOKEN, "garage-2741", "닉네임",
                Language.EN, "Etc/Unknown", "USD", UnitSystem.MPG_US));

        assertThat(saved.getTimeZone()).isEqualTo("UTC");
    }

    private void givenUsableToken(String email) {
        String hash = LinkToken.hash(TOKEN);
        when(tokenRepository.findUsableEmail(hash, NOW)).thenReturn(Optional.of(email));
        when(tokenRepository.findByTokenHash(hash)).thenReturn(Optional.of(new SignUpToken(email, hash, NOW.plusHours(1))));
    }

    // 다른 스레드의 발급 작업

    @Test
    @DisplayName("맡긴 작업은 만료 링크를 먼저 정리한 뒤 발급한다")
    void scheduledJobCleansThenIssues() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());

        service.request("new@odolog.com", Language.KO, "10.0.0.1");
        runScheduled();

        verify(tokenRepository).deleteByExpiresAtBefore(NOW);
        verify(tokenRepository).save(any());
        verify(mailer).sendVerification(eq("new@odolog.com"), any(), eq(SignUpService.VALID_HOURS), eq(Language.KO));
    }

    @Test
    @DisplayName("언어를 안 보내면 한국어 메일")
    void defaultsToKorean() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());

        service.request("new@odolog.com", null, "10.0.0.1");
        runScheduled();

        verify(mailer).sendVerification(eq("new@odolog.com"), any(), anyInt(), eq(Language.KO));
    }

    @Test
    @DisplayName("만료 정리가 실패해도 발급은 계속된다")
    void cleanupFailureDoesNotBlockIssue() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(tokenRepository.deleteByExpiresAtBefore(any())).thenThrow(new CannotAcquireLockException("changed"));

        service.request("new@odolog.com", Language.KO, "10.0.0.1");
        runScheduled();

        verify(tokenRepository).save(any());
    }

    @Test
    @DisplayName("동시 요청과 한 번 충돌하면 다시 시도해 보낸다")
    void retriesOnceOnConcurrencyFailure() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(tokenRepository.deleteByEmail("new@odolog.com"))
                .thenThrow(new CannotAcquireLockException("changed"))
                .thenReturn(0);

        service.request("new@odolog.com", Language.KO, "10.0.0.1");
        runScheduled();

        verify(tokenRepository, times(2)).deleteByEmail("new@odolog.com");
        verify(tokenRepository).save(any());
        verify(mailer).sendVerification(eq("new@odolog.com"), any(), anyInt(), any());
    }

    @Test
    @DisplayName("두 번 충돌하면 포기한다 — 메일이 없고 예외도 밖으로 나가지 않는다")
    void givesUpAfterSecondConcurrencyFailure() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(tokenRepository.deleteByEmail("new@odolog.com")).thenThrow(new CannotAcquireLockException("changed"));

        service.request("new@odolog.com", Language.KO, "10.0.0.1");
        runScheduled();

        verify(tokenRepository, times(2)).deleteByEmail("new@odolog.com");
        verify(tokenRepository, never()).save(any());
        // 하루 한도만 물음. 메일은 없음
        verify(mailer, atMostOnce()).requireCapacity();
        verifyNoMoreInteractions(mailer);
    }

    @Test
    @DisplayName("충돌이 아닌 오류는 다시 시도하지 않는다")
    void otherFailureIsNotRetried() {
        when(userRepository.findByEmail("new@odolog.com")).thenThrow(new IllegalStateException("db down"));

        service.request("new@odolog.com", Language.KO, "10.0.0.1");
        runScheduled();

        verify(userRepository, times(1)).findByEmail("new@odolog.com");
        // 하루 한도만 물음. 메일은 없음
        verify(mailer, atMostOnce()).requireCapacity();
        verifyNoMoreInteractions(mailer);
    }

    @Test
    @DisplayName("작업이 끝나면 대기 자리를 돌려준다 — 실패한 작업도")
    void slotReturnedAfterJob() {
        when(userRepository.findByEmail(any())).thenThrow(new IllegalStateException("db down"));
        for (int i = 0; i < SignUpService.MAX_PENDING; i++) {
            service.request("a" + i + "@odolog.com", null, "10.0.0.1");
        }
        runScheduled();

        service.request("late@odolog.com", null, "10.0.0.1");
        assertThat(scheduled).hasSize(1);
    }

    @Test
    @DisplayName("실행기가 작업을 거절해도 204 로 끝나고 대기 자리를 돌려준다")
    void rejectedJobReturnsSlot() {
        List<Runnable> accepted = new ArrayList<>();
        int[] calls = {0};
        SignUpService rejecting = new SignUpService(userRepository, tokenRepository, mailer, rateLimiter, task -> {
            if (calls[0]++ < SignUpService.MAX_PENDING) {
                throw new TaskRejectedException("full");
            }
            accepted.add(task);
        }, transactionManager, passwordEncoder, Clock.fixed(FIXED, ZoneOffset.UTC));

        for (int i = 0; i <= SignUpService.MAX_PENDING; i++) {
            rejecting.request("a" + i + "@odolog.com", null, "10.0.0.1");
        }

        // 거절된 만큼 자리가 남아 있어야 마지막 요청이 맡겨진다
        assertThat(accepted).hasSize(1);
    }

    private void runScheduled() {
        List<Runnable> jobs = new ArrayList<>(scheduled);
        scheduled.clear();
        jobs.forEach(Runnable::run);
    }

    @Test
    @DisplayName("오늘 보낼 메일이 찼으면 429 — 발급을 맡기지도 않는다")
    void rejectsWhenMailIsFull() {
        org.mockito.Mockito.doThrow(new com.odolog.app.common.exception.type.TooManyRequestsException(
                com.odolog.app.common.exception.ErrorCode.MAIL_DAILY_LIMIT, "가득", 1440)).when(mailer).requireCapacity();

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> service.request("new@example.com", Language.KO, "1.1.1.1"))
                .isInstanceOf(com.odolog.app.common.exception.type.TooManyRequestsException.class);

        org.assertj.core.api.Assertions.assertThat(scheduled).isEmpty();
    }

    @Test
    @DisplayName("링크를 확인하고 비밀번호를 해시하는 사이 만료됐으면 계정을 만들지 않는다")
    void completeExpiredWhileWaiting() {
        String hash = LinkToken.hash(TOKEN);
        when(tokenRepository.findUsableEmail(hash, NOW)).thenReturn(Optional.of("new@odolog.com"));
        when(tokenRepository.findByTokenHash(hash))
                .thenReturn(Optional.of(new SignUpToken("new@odolog.com", hash, NOW)));

        assertThatThrownBy(() -> service.complete(new SignUpRequest(TOKEN, "garage-2741", "닉네임",
                null, null, null, null)))
                .isInstanceOf(AuthenticationFailedException.class);
        verify(userRepository, never()).save(any());
    }
}
