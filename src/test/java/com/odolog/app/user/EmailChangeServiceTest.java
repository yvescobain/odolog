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
import com.odolog.app.user.domain.EmailChangeToken;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.EmailChangeRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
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
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.atMostOnce;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmailChangeServiceTest {

    @Mock
    private UserService userService;

    @Mock
    private UserRepository userRepository;

    @Mock
    private EmailChangeTokenRepository tokenRepository;

    @Mock
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Mock
    private EmailChangeMailer mailer;

    @Mock
    private LoginAttemptLimiter rateLimiter;

    /** 콜백을 그냥 실행하는 가짜. 실제 트랜잭션·잠금은 EmailChangeFlowTest 가 봄 */
    @Mock
    private PlatformTransactionManager transactionManager;

    /** 다른 스레드 대신 넘겨받은 작업을 모아 두는 실행기 */
    private final List<Runnable> scheduled = new ArrayList<>();

    private EmailChangeService service;
    private User user;

    private static final Instant FIXED = Instant.parse("2026-12-17T00:00:00Z");
    private static final LocalDateTime NOW = LocalDateTime.ofInstant(FIXED, ZoneOffset.UTC);
    private static final String TOKEN = "raw-token";

    @BeforeEach
    void setUp() {
        service = new EmailChangeService(userService, userRepository, tokenRepository, passwordResetTokenRepository,
                mailer, rateLimiter, scheduled::add, transactionManager, Clock.fixed(FIXED, ZoneOffset.UTC));
        user = new User("me@odolog.com", "hash", "나");
        user.changeLanguage(Language.EN);
        ReflectionTestUtils.setField(user, "id", 1L);
    }

    // 링크 요청

    @Test
    @DisplayName("요청 스레드는 횟수·비밀번호만 본다 — 새 주소의 가입 여부 조회·저장·메일은 실행기로")
    void requestVerifiesPasswordThenSchedules() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(userService.verifyPassword(1L, "password1234")).thenReturn("hash");

        service.request(1L, new EmailChangeRequest("new@odolog.com", "password1234"));

        verify(rateLimiter).acquire(eq("email-change:1"), eq(ErrorCode.TOO_MANY_EMAIL_CHANGE_REQUESTS), any());
        verifyNoInteractions(tokenRepository);
        // 하루 한도만 물음. 메일은 없음
        verify(mailer, atMostOnce()).requireCapacity();
        verifyNoMoreInteractions(mailer);
        assertThat(scheduled).hasSize(1);
    }

    @Test
    @DisplayName("지금 주소와 같으면 400 SAME_EMAIL 이고 비밀번호까지 가지 않는다")
    void requestSameEmail() {
        when(userRepository.findByEmail("ME@odolog.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> service.request(1L, new EmailChangeRequest("ME@odolog.com", "password1234")))
                .isInstanceOfSatisfying(InvalidRequestException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.SAME_EMAIL));
        verify(userService, never()).verifyPassword(any(), any());
        assertThat(scheduled).isEmpty();
    }

    @Test
    @DisplayName("비밀번호가 틀리면 401 이고 메일 작업을 맡기지 않는다")
    void requestWrongPassword() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(userService.verifyPassword(1L, "wrong"))
                .thenThrow(new AuthenticationFailedException(ErrorCode.WRONG_PASSWORD, "틀림"));

        assertThatThrownBy(() -> service.request(1L, new EmailChangeRequest("new@odolog.com", "wrong")))
                .isInstanceOf(AuthenticationFailedException.class);
        assertThat(scheduled).isEmpty();
    }

    @Test
    @DisplayName("한도에 걸리면 429 이고 비밀번호를 맞춰 보지 않는다")
    void requestLimited() {
        doThrow(new TooManyRequestsException(ErrorCode.TOO_MANY_EMAIL_CHANGE_REQUESTS, "잠김", 10))
                .when(rateLimiter).acquire(any(), any(), any());

        assertThatThrownBy(() -> service.request(1L, new EmailChangeRequest("new@odolog.com", "password1234")))
                .isInstanceOf(TooManyRequestsException.class);
        verifyNoInteractions(userService);
    }

    // 발급

    @Test
    @DisplayName("새 주소가 비어 있으면 옛 링크를 지우고 해시만 저장한 뒤 새 주소엔 링크, 옛 주소엔 요청 알림")
    void issueForFreeAddress() {
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());

        service.issue(1L, "hash", "new@odolog.com");

        verify(tokenRepository).deleteByUserId(1L);
        ArgumentCaptor<EmailChangeToken> saved = ArgumentCaptor.forClass(EmailChangeToken.class);
        verify(tokenRepository).save(saved.capture());
        ArgumentCaptor<String> mailed = ArgumentCaptor.forClass(String.class);
        verify(mailer).sendVerification(eq("new@odolog.com"), mailed.capture(),
                eq(EmailChangeService.VALID_HOURS), eq(Language.EN));
        verify(mailer).sendRequested("me@odolog.com", "new@odolog.com", Language.EN);

        assertThat(saved.getValue().getNewEmail()).isEqualTo("new@odolog.com");
        assertThat(saved.getValue().getExpiresAt()).isEqualTo(NOW.plusHours(EmailChangeService.VALID_HOURS));
        // DB 에는 원본이 아니라 해시
        assertThat(saved.getValue().getTokenHash()).isEqualTo(LinkToken.hash(mailed.getValue()));
    }

    @Test
    @DisplayName("새 주소가 남의 계정이면 링크 없이 그 계정의 언어로 안내만 — 옛 주소의 알림은 똑같이 간다")
    void issueForTakenAddress() {
        User other = new User("taken@odolog.com", "x", "남");
        other.changeLanguage(Language.JA);
        ReflectionTestUtils.setField(other, "id", 2L);
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(userRepository.findByEmail("taken@odolog.com")).thenReturn(Optional.of(other));

        service.issue(1L, "hash", "taken@odolog.com");

        verify(mailer).sendAddressInUse("taken@odolog.com", Language.JA);
        verify(mailer).sendRequested("me@odolog.com", "taken@odolog.com", Language.EN);
        verify(mailer, never()).sendVerification(anyString(), anyString(), anyInt(), any());
        verify(tokenRepository, never()).save(any());
    }

    @Test
    @DisplayName("확인 뒤 비밀번호가 바뀌었으면 아무것도 보내지 않는다 — 재설정이 변경을 막는 길")
    void issueSkipsWhenPasswordChanged() {
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));

        service.issue(1L, "older-hash", "new@odolog.com");

        verifyNoInteractions(tokenRepository);
        // 하루 한도만 물음. 메일은 없음
        verify(mailer, atMostOnce()).requireCapacity();
        verifyNoMoreInteractions(mailer);
    }

    // 확정

    @Test
    @DisplayName("링크를 열면 주소가 바뀌고 그 사용자의 변경·재설정 링크가 지워지며 옛 주소로 완료 알림")
    void confirmChangesEmail() {
        EmailChangeToken token = new EmailChangeToken(user, "new@odolog.com", LinkToken.hash(TOKEN), NOW.plusHours(1));
        when(tokenRepository.findUsableOwnerId(LinkToken.hash(TOKEN), NOW)).thenReturn(Optional.of(1L));
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(tokenRepository.findByTokenHash(LinkToken.hash(TOKEN))).thenReturn(Optional.of(token));
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());

        Long changed = service.confirm(TOKEN);

        assertThat(changed).isEqualTo(1L);
        assertThat(user.getEmail()).isEqualTo("new@odolog.com");
        verify(tokenRepository).deleteByUserId(1L);
        verify(passwordResetTokenRepository).deleteByUserId(1L);
        verify(mailer).sendChanged("me@odolog.com", "new@odolog.com", Language.EN);
    }

    @Test
    @DisplayName("쓸 수 없는 링크면 401 EMAIL_CHANGE_LINK_INVALID")
    void confirmInvalidLink() {
        when(tokenRepository.findUsableOwnerId(LinkToken.hash(TOKEN), NOW)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.confirm(TOKEN))
                .isInstanceOfSatisfying(AuthenticationFailedException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.EMAIL_CHANGE_LINK_INVALID));
        verify(userRepository, never()).findLockedById(any());
    }

    @Test
    @DisplayName("기다리는 사이 링크가 지워졌으면(재발급·비밀번호 변경) 401 이고 주소는 그대로")
    void confirmTokenGoneWhileWaiting() {
        when(tokenRepository.findUsableOwnerId(LinkToken.hash(TOKEN), NOW)).thenReturn(Optional.of(1L));
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(tokenRepository.findByTokenHash(LinkToken.hash(TOKEN))).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.confirm(TOKEN)).isInstanceOf(AuthenticationFailedException.class);
        assertThat(user.getEmail()).isEqualTo("me@odolog.com");
    }

    @Test
    @DisplayName("그 사이 새 주소로 다른 계정이 생겼으면 409 EMAIL_DUPLICATE 이고 주소는 그대로")
    void confirmAddressTakenMeanwhile() {
        User other = new User("new@odolog.com", "x", "남");
        ReflectionTestUtils.setField(other, "id", 2L);
        EmailChangeToken token = new EmailChangeToken(user, "new@odolog.com", LinkToken.hash(TOKEN), NOW.plusHours(1));
        when(tokenRepository.findUsableOwnerId(LinkToken.hash(TOKEN), NOW)).thenReturn(Optional.of(1L));
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(tokenRepository.findByTokenHash(LinkToken.hash(TOKEN))).thenReturn(Optional.of(token));
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.of(other));

        assertThatThrownBy(() -> service.confirm(TOKEN))
                .isInstanceOfSatisfying(ConflictException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.EMAIL_DUPLICATE));
        assertThat(user.getEmail()).isEqualTo("me@odolog.com");
        verify(mailer, never()).sendChanged(any(), any(), any());
    }

    // 다른 스레드의 발급 작업

    private void requestFor(String newEmail) {
        when(userService.verifyPassword(1L, "password1234")).thenReturn("hash");
        service.request(1L, new EmailChangeRequest(newEmail, "password1234"));
    }

    @Test
    @DisplayName("맡긴 작업은 만료 링크를 먼저 정리한 뒤, 요청 때 맞춘 해시로 발급한다")
    void scheduledJobCleansThenIssues() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));

        requestFor("new@odolog.com");
        runScheduled();

        verify(tokenRepository).deleteByExpiresAtBefore(NOW);
        verify(tokenRepository).save(any());
    }

    @Test
    @DisplayName("만료 정리가 실패해도 발급은 계속된다")
    void cleanupFailureDoesNotBlockIssue() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(tokenRepository.deleteByExpiresAtBefore(any())).thenThrow(new CannotAcquireLockException("changed"));

        requestFor("new@odolog.com");
        runScheduled();

        verify(tokenRepository).save(any());
    }

    @Test
    @DisplayName("동시 요청과 한 번 충돌하면 다시 시도해 보낸다")
    void retriesOnceOnConcurrencyFailure() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(tokenRepository.deleteByUserId(1L)).thenThrow(new CannotAcquireLockException("changed")).thenReturn(0);

        requestFor("new@odolog.com");
        runScheduled();

        verify(tokenRepository, times(2)).deleteByUserId(1L);
        verify(mailer).sendVerification(eq("new@odolog.com"), any(), anyInt(), any());
    }

    @Test
    @DisplayName("두 번 충돌하면 포기한다 — 메일이 없고 예외도 밖으로 나가지 않는다")
    void givesUpAfterSecondConcurrencyFailure() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(tokenRepository.deleteByUserId(1L)).thenThrow(new CannotAcquireLockException("changed"));

        requestFor("new@odolog.com");
        runScheduled();

        verify(tokenRepository, times(2)).deleteByUserId(1L);
        verify(tokenRepository, never()).save(any());
        // 하루 한도만 물음. 메일은 없음
        verify(mailer, atMostOnce()).requireCapacity();
        verifyNoMoreInteractions(mailer);
    }

    @Test
    @DisplayName("충돌이 아닌 오류는 다시 시도하지 않는다")
    void otherFailureIsNotRetried() {
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.empty());
        when(userRepository.findLockedById(1L)).thenThrow(new IllegalStateException("db down"));

        requestFor("new@odolog.com");
        runScheduled();

        verify(userRepository, times(1)).findLockedById(1L);
        // 하루 한도만 물음. 메일은 없음
        verify(mailer, atMostOnce()).requireCapacity();
        verifyNoMoreInteractions(mailer);
    }

    @Test
    @DisplayName("새 주소가 이미 내 주소면(그 사이 바뀜) 아무 메일도 보내지 않는다")
    void issueSkipsWhenAddressAlreadyMine() {
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.of(user));

        service.issue(1L, "hash", "new@odolog.com");

        // 하루 한도만 물음. 메일은 없음
        verify(mailer, atMostOnce()).requireCapacity();
        verifyNoMoreInteractions(mailer);
        verify(tokenRepository, never()).save(any());
    }

    @Test
    @DisplayName("대기 작업이 상한에 닿으면 조용히 버리고, 작업이 끝나면 자리를 돌려준다")
    void pendingLimitAndRelease() {
        when(userRepository.findByEmail(any())).thenReturn(Optional.empty());
        when(userService.verifyPassword(1L, "password1234")).thenReturn("hash");
        for (int i = 0; i < EmailChangeService.MAX_PENDING + 3; i++) {
            service.request(1L, new EmailChangeRequest("n" + i + "@odolog.com", "password1234"));
        }
        assertThat(scheduled).hasSize(EmailChangeService.MAX_PENDING);

        runScheduled();
        service.request(1L, new EmailChangeRequest("late@odolog.com", "password1234"));
        assertThat(scheduled).hasSize(1);
    }

    @Test
    @DisplayName("실행기가 작업을 거절해도 204 로 끝나고 대기 자리를 돌려준다")
    void rejectedJobReturnsSlot() {
        List<Runnable> accepted = new ArrayList<>();
        int[] calls = {0};
        EmailChangeService rejecting = new EmailChangeService(userService, userRepository, tokenRepository,
                passwordResetTokenRepository, mailer, rateLimiter, task -> {
                    if (calls[0]++ < EmailChangeService.MAX_PENDING) {
                        throw new TaskRejectedException("full");
                    }
                    accepted.add(task);
                }, transactionManager, Clock.fixed(FIXED, ZoneOffset.UTC));
        when(userRepository.findByEmail(any())).thenReturn(Optional.empty());
        when(userService.verifyPassword(1L, "password1234")).thenReturn("hash");

        for (int i = 0; i <= EmailChangeService.MAX_PENDING; i++) {
            rejecting.request(1L, new EmailChangeRequest("n" + i + "@odolog.com", "password1234"));
        }

        assertThat(accepted).hasSize(1);
    }

    private void runScheduled() {
        List<Runnable> jobs = new ArrayList<>(scheduled);
        scheduled.clear();
        jobs.forEach(Runnable::run);
    }

    @Test
    @DisplayName("새 주소의 계정이 바로 나 자신이면(그 사이 같은 주소로 바뀜) 409 가 아니라 그대로 마친다")
    void confirmWhenAddressIsAlreadyMine() {
        EmailChangeToken token = new EmailChangeToken(user, "new@odolog.com", LinkToken.hash(TOKEN), NOW.plusHours(1));
        when(tokenRepository.findUsableOwnerId(LinkToken.hash(TOKEN), NOW)).thenReturn(Optional.of(1L));
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        when(tokenRepository.findByTokenHash(LinkToken.hash(TOKEN))).thenReturn(Optional.of(token));
        when(userRepository.findByEmail("new@odolog.com")).thenReturn(Optional.of(user));

        assertThat(service.confirm(TOKEN)).isEqualTo(1L);
        assertThat(user.getEmail()).isEqualTo("new@odolog.com");
    }

    @Test
    @DisplayName("계정의 하루 횟수나 메일 전체 한도에 닿으면 429 이고 메일 작업을 맡기지 않는다")
    void requestStopsAtMailLimits() {
        doThrow(new TooManyRequestsException(ErrorCode.MAIL_DAILY_LIMIT, "가득", 60)).when(mailer).requireCapacity();
        assertThatThrownBy(() -> service.request(1L, new EmailChangeRequest("new@odolog.com", "password1234")))
                .isInstanceOf(TooManyRequestsException.class);

        doThrow(new TooManyRequestsException(ErrorCode.MAIL_REQUEST_DAILY_LIMIT, "많음", 60))
                .when(rateLimiter).acquireDaily(eq("email-change-day:1"), anyInt(),
                        eq(ErrorCode.MAIL_REQUEST_DAILY_LIMIT), anyString());
        assertThatThrownBy(() -> service.request(1L, new EmailChangeRequest("new@odolog.com", "password1234")))
                .isInstanceOfSatisfying(TooManyRequestsException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.MAIL_REQUEST_DAILY_LIMIT));

        assertThat(scheduled).isEmpty();
    }

    @Test
    @DisplayName("링크를 확인하고 잠그는 사이 만료됐으면 401 이고 주소는 그대로")
    void confirmExpiredWhileWaiting() {
        String hash = LinkToken.hash(TOKEN);
        when(tokenRepository.findUsableOwnerId(hash, NOW)).thenReturn(Optional.of(1L));
        when(userRepository.findLockedById(1L)).thenReturn(Optional.of(user));
        // 만료 시각은 쓸 수 없는 쪽
        when(tokenRepository.findByTokenHash(hash))
                .thenReturn(Optional.of(new EmailChangeToken(user, "new@odolog.com", hash, NOW)));

        assertThatThrownBy(() -> service.confirm(TOKEN)).isInstanceOf(AuthenticationFailedException.class);

        assertThat(user.getEmail()).isEqualTo("me@odolog.com");
    }
}
