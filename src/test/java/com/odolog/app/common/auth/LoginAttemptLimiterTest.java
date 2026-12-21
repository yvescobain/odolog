package com.odolog.app.common.auth;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LoginAttemptLimiterTest {

    /** 시계 주입. 잠금 만료 테스트용 */
    private static final class MovableClock extends Clock {
        private Instant now = Instant.parse("2026-09-21T00:00:00Z");

        void advance(Duration amount) {
            now = now.plus(amount);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }
    }

    private static final String REASON = "로그인 시도가 너무 많습니다.";

    private void attempt(LoginAttemptLimiter limiter, String key) {
        limiter.acquire(key, ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON);
    }

    private void attempt(LoginAttemptLimiter limiter, String key, int times) {
        for (int i = 0; i < times; i++) {
            attempt(limiter, key);
        }
    }

    @Test
    @DisplayName("한도까지는 막지 않는다")
    void allowsUpToThreshold() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());

        assertThatCode(() -> attempt(limiter, "a@odolog.com", 10)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("공유 키(IP)는 한 사람 한도의 다섯 배까지 받는다")
    void sharedKeyAllowsFiveTimes() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        for (int i = 0; i < 50; i++) {
            limiter.acquireShared("login-ip:1.2.3.4", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON);
        }

        assertThatThrownBy(() -> limiter.acquireShared("login-ip:1.2.3.4", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON))
                .isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("한도를 넘는 시도는 429를 던진다")
    void locksOverThreshold() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        attempt(limiter, "a@odolog.com", 10);

        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com"))
                .isInstanceOf(TooManyRequestsException.class)
                .hasMessageContaining("다시 시도");
    }

    @Test
    @DisplayName("남은 분은 올림한다. 막 잠기면 10분, 9분 30초 뒤면 1분")
    void roundsRemainingMinutesUp() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        attempt(limiter, "a@odolog.com", 10);

        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com"))
                .isInstanceOfSatisfying(TooManyRequestsException.class,
                        e -> assertThat(e.getRetryAfterMinutes()).isEqualTo(10))
                .hasMessageContaining("10분 후");

        clock.advance(Duration.ofSeconds(30));
        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com"))
                .isInstanceOfSatisfying(TooManyRequestsException.class,
                        e -> assertThat(e.getRetryAfterMinutes()).isEqualTo(10));

        clock.advance(Duration.ofSeconds(9 * 60));
        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com"))
                .isInstanceOfSatisfying(TooManyRequestsException.class,
                        e -> assertThat(e.getRetryAfterMinutes()).isEqualTo(1));
    }

    @Test
    @DisplayName("잠긴 이유는 부르는 쪽이 넘긴 문장을 그대로 쓴다")
    void usesCallerSuppliedReason() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        for (int i = 0; i < 10; i++) {
            limiter.acquire("signup-ip:10.0.0.1", ErrorCode.TOO_MANY_SIGNUP_ATTEMPTS, "회원가입 시도가 너무 많습니다.");
        }

        // 잠금 문구는 호출하는 쪽이 결정
        assertThatThrownBy(() -> limiter.acquire("signup-ip:10.0.0.1", ErrorCode.TOO_MANY_SIGNUP_ATTEMPTS, "회원가입 시도가 너무 많습니다."))
                .isInstanceOf(TooManyRequestsException.class)
                .hasMessageContaining("회원가입 시도가 너무 많습니다.");
    }

    @Test
    @DisplayName("잠금은 시간이 지나면 풀리고 처음부터 다시 센다")
    void unlocksAfterLockDuration() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        attempt(limiter, "a@odolog.com", 10);
        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com")).isInstanceOf(TooManyRequestsException.class);

        clock.advance(Duration.ofMinutes(11));

        assertThatCode(() -> attempt(limiter, "a@odolog.com", 10)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("잠긴 동안의 시도는 잠금을 늘리지 않는다")
    void lockedAttemptsDoNotExtendLock() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        attempt(limiter, "a@odolog.com", 10);
        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com")).isInstanceOf(TooManyRequestsException.class);

        clock.advance(Duration.ofMinutes(9));
        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com")).isInstanceOf(TooManyRequestsException.class);
        clock.advance(Duration.ofMinutes(2));

        assertThatCode(() -> attempt(limiter, "a@odolog.com")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("시도 사이 간격이 창을 넘으면 처음부터 다시 센다")
    void forgetsOldAttempts() {
        // 드문 오타가 누적되어 잠기지 않음
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);

        for (int i = 0; i < 20; i++) {
            attempt(limiter, "a@odolog.com");
            clock.advance(Duration.ofMinutes(11));
        }

        assertThatCode(() -> attempt(limiter, "a@odolog.com")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("창은 첫 시도부터 10분이다 — 창보다 짧은 간격으로 드문드문 이어진 시도는 쌓이지 않는다")
    void windowStartsAtFirstAttempt() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);

        // 마지막 시도 기준이면 9분 간격은 영영 초기화되지 않아 11번째에 잠김
        for (int i = 0; i < 20; i++) {
            assertThatCode(() -> attempt(limiter, "a@odolog.com")).doesNotThrowAnyException();
            clock.advance(Duration.ofMinutes(9));
        }
    }

    @Test
    @DisplayName("같은 창 안에서 한도를 넘으면 시도 간격과 무관하게 잠근다")
    void locksWithinOneWindow() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);

        // 10번을 9분에 나눠 보내고 11번째도 창(10분) 안
        for (int i = 0; i < 10; i++) {
            attempt(limiter, "a@odolog.com");
            clock.advance(Duration.ofSeconds(54));
        }

        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com"))
                .isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("되돌린 시도는 한도에 세지 않는다 — 같은 IP 의 성공한 로그인이 쌓여 잠기지 않음")
    void refundedAttemptsDoNotCount() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());

        for (int i = 0; i < 100; i++) {
            limiter.acquireShared("login-ip:1.2.3.4", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON);
            limiter.refund("login-ip:1.2.3.4");
        }

        assertThatCode(() -> limiter.acquireShared("login-ip:1.2.3.4", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("되돌리기는 자기 시도 하나만 — 사이에 끼운 성공이 앞선 실패 집계를 지우지 않는다")
    void refundKeepsOtherFailures() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());

        attempt(limiter, "login-ip:1.2.3.4", 5);
        for (int i = 0; i < 10; i++) {
            attempt(limiter, "login-ip:1.2.3.4");
            limiter.refund("login-ip:1.2.3.4");
        }
        attempt(limiter, "login-ip:1.2.3.4", 5);

        // 실패만 11번째
        assertThatThrownBy(() -> attempt(limiter, "login-ip:1.2.3.4"))
                .isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("되돌려도 이미 걸린 잠금은 풀리지 않는다")
    void refundDoesNotLift() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        attempt(limiter, "a@odolog.com", 10);
        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com")).isInstanceOf(TooManyRequestsException.class);

        limiter.refund("a@odolog.com");

        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com")).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("성공하면 기록을 지운다")
    void successClearsAttempts() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        attempt(limiter, "a@odolog.com", 9);

        limiter.recordSuccess("a@odolog.com");

        assertThatCode(() -> attempt(limiter, "a@odolog.com", 10)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("대소문자와 공백을 다르게 써도 같은 계정으로 센다")
    void normalizesEmailKey() {
        // 대소문자 교차 우회 차단
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());

        attempt(limiter, "A@Odolog.com", 5);
        attempt(limiter, "  a@odolog.com  ", 5);

        assertThatThrownBy(() -> attempt(limiter, "a@odolog.com"))
                .isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("다른 계정의 시도는 서로 영향을 주지 않는다")
    void countsPerAccount() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());

        attempt(limiter, "a@odolog.com", 10);

        assertThatCode(() -> attempt(limiter, "b@odolog.com")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("동시에 들어온 시도도 한도만큼만 통과한다")
    void concurrentAttemptsRespectLimit() throws InterruptedException {
        // 확인과 집계가 따로면 BCrypt 동안 모두 확인을 통과
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        ExecutorService pool = Executors.newFixedThreadPool(16);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger passed = new AtomicInteger();

        for (int i = 0; i < 200; i++) {
            pool.submit(() -> {
                start.await();
                try {
                    attempt(limiter, "a@odolog.com");
                    passed.incrementAndGet();
                } catch (TooManyRequestsException ignored) {
                    // 잠김
                }
                return null;
            });
        }
        start.countDown();
        pool.shutdown();
        assertThat(pool.awaitTermination(10, TimeUnit.SECONDS)).isTrue();

        assertThat(passed.get()).isEqualTo(10);
    }

    @Test
    @DisplayName("서로 다른 키가 상한을 넘게 쏟아져도 한 번만 시도한 키부터 버리고 잠긴 키는 남긴다")
    void dropsOneShotKeysWhenFlooded() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        for (int i = 0; i < 11; i++) {
            try {
                limiter.acquire("login:victim@x.com", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, "잠김.");
            } catch (TooManyRequestsException expected) {
                // 11번째에 잠김
            }
        }

        // 10분 안의 서로 다른 키 대량 유입
        for (int i = 0; i < 100_002; i++) {
            limiter.acquire("password-reset:flood" + i + "@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        }

        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        assertThat(map.size()).isLessThan(100_000);
        assertThatThrownBy(() -> limiter.acquire("login:victim@x.com", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, "잠김."))
                .isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("키마다 두 번씩 쏟아내도 맵이 상한을 넘어 자라지 않는다 — 시도 횟수가 아니라 오래 쉰 순서로 버린다")
    void evictsIdlestEvenWhenEachKeyTriedTwice() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);

        for (int i = 0; i < LoginAttemptLimiter.HARD_LIMIT + 10; i++) {
            String key = "password-reset:flood" + i + "@x.com";
            limiter.acquire(key, ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
            limiter.acquire(key, ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
            if (i % 1000 == 0) {
                clock.advance(Duration.ofMillis(1));
            }
        }

        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        assertThat(map.size()).isLessThanOrEqualTo(LoginAttemptLimiter.HARD_LIMIT);
    }

    @Test
    @DisplayName("키가 만 개를 넘으면 창보다 오래 쉰 키를 정리하고, 최근에 잠긴 키는 남긴다")
    void purgesIdleKeysButKeepsRecentLock() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        for (int i = 0; i < 10_000; i++) {
            limiter.acquire("password-reset:flood" + i + "@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        }

        // 9분 뒤 잠긴 키. 정리 시점(11분)에는 마지막 시도가 2분 전
        clock.advance(Duration.ofMinutes(9));
        for (int i = 0; i < 11; i++) {
            try {
                attempt(limiter, "login:victim@x.com");
            } catch (TooManyRequestsException expected) {
                // 11번째에 잠김
            }
        }

        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        // 9분째에도 정리는 돌지만 창(10분) 안의 키는 남김
        assertThat(map).hasSize(10_001);

        clock.advance(Duration.ofMinutes(2));
        attempt(limiter, "login:trigger@x.com");

        // 11분 쉰 만 개는 정리, 잠긴 키와 방금 시도한 키만 남음
        assertThat(map).hasSize(2);
        assertThatThrownBy(() -> attempt(limiter, "login:victim@x.com"))
                .isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("하루 한도는 첫 시도부터 하루 동안 세고, 넘으면 그 창이 끝날 때까지 잠근다")
    void dailyLimitLocksUntilWindowEnds() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        Runnable invite = () -> limiter.acquireDaily("share-invite-day:1", 30,
                ErrorCode.SHARE_INVITE_DAILY_LIMIT, "하루 한도.");

        // 10분 창이면 풀렸을 간격으로 나눠 보내도 하루에 30번
        for (int i = 0; i < 30; i++) {
            invite.run();
            clock.advance(Duration.ofMinutes(20));
        }
        // 첫 시도에서 10시간 지난 시점의 31번째
        assertThatThrownBy(invite::run).isInstanceOfSatisfying(TooManyRequestsException.class, e -> {
            assertThat(e.getCode()).isEqualTo(ErrorCode.SHARE_INVITE_DAILY_LIMIT);
            assertThat(e.getRetryAfterMinutes()).isEqualTo(14 * 60);
        });

        clock.advance(Duration.ofHours(13).plusMinutes(59));
        assertThatThrownBy(invite::run).isInstanceOf(TooManyRequestsException.class);

        clock.advance(Duration.ofMinutes(2));
        assertThatCode(invite::run).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("정리할 때 하루 창의 기록은 10분 쉬었다고 지우지 않는다")
    void purgeKeepsDailyRecords() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        for (int i = 0; i < 30; i++) {
            limiter.acquireDaily("share-invite-day:1", 30, ErrorCode.SHARE_INVITE_DAILY_LIMIT, "하루 한도.");
        }
        for (int i = 0; i < 10_000; i++) {
            limiter.acquire("password-reset:flood" + i + "@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        }

        clock.advance(Duration.ofHours(1));
        attempt(limiter, "login:trigger@x.com");

        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        assertThat(map).hasSize(2);
        assertThatThrownBy(() -> limiter.acquireDaily("share-invite-day:1", 30,
                ErrorCode.SHARE_INVITE_DAILY_LIMIT, "하루 한도.")).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("재설정을 마치면 그 계정 키와 모든 IP 짝 키를 지우고, 접두사만 같은 다른 계정은 남긴다")
    void forgetWithPairsClearsAccountAndPairsOnly() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(Clock.systemUTC(), 1);
        String account = "login:a@b.com";
        limiter.acquire(LoginAttemptLimiter.pair(account, "1.1.1.1"), ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, "잠김");
        limiter.acquire(LoginAttemptLimiter.pair("login:a@b.com.x", "1.1.1.1"), ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, "잠김");

        limiter.forgetWithPairs(account);

        // 지워진 짝은 다시 한 번 통과
        assertThatCode(() -> limiter.acquire(LoginAttemptLimiter.pair(account, "1.1.1.1"),
                ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, "잠김")).doesNotThrowAnyException();
        // 다른 계정의 짝은 남아 두 번째에서 잠김
        assertThatThrownBy(() -> limiter.acquire(LoginAttemptLimiter.pair("login:a@b.com.x", "1.1.1.1"),
                ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, "잠김")).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("계정 키가 잠겨 거절된 시도는 짝 키에 세지 않는다 — 계정 잠금이 풀린 뒤 자기 짝 잠금으로 더 기다리지 않게")
    void rejectedByAccountLockDoesNotCountOnPair() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        String account = "login:victim@odolog.com";

        // 다섯 곳에서 짝 한도(10)씩 채우면 계정 전체(50)가 다음 시도에 잠김
        for (int ip = 1; ip <= 5; ip++) {
            for (int i = 0; i < 10; i++) {
                limiter.acquirePaired(account, "10.0.0." + ip, ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON);
            }
        }
        assertThatThrownBy(() -> limiter.acquirePaired(account, "10.0.0.6", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON))
                .isInstanceOf(TooManyRequestsException.class);

        // 잠긴 동안 진짜 사용자가 자기 IP 에서 열한 번 다시 누름
        clock.advance(Duration.ofMinutes(5));
        for (int i = 0; i < 11; i++) {
            assertThatThrownBy(() -> limiter.acquirePaired(account, "192.168.0.7", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON))
                    .isInstanceOf(TooManyRequestsException.class);
        }

        // 계정 잠금이 풀리면 바로 시도할 수 있음
        clock.advance(Duration.ofMinutes(5).plusSeconds(1));
        assertThatCode(() -> limiter.acquirePaired(account, "192.168.0.7", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("이메일에 짝 키 모양(주소|IP)을 적어 보내도 남의 짝 키를 올리지 못한다")
    void emailShapedLikePairDoesNotHitVictimPair() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(Clock.systemUTC());
        String victim = "login:victim@odolog.com";

        // 공격자가 자기 IP 에서 피해자의 짝 키와 같은 글자를 계정 키로 열 번
        for (int i = 0; i < 10; i++) {
            limiter.acquirePaired("login:victim@odolog.com|1.2.3.4", "9.9.9.9",
                    ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON);
        }

        // 피해자는 자기 IP 에서 첫 시도
        assertThatCode(() -> limiter.acquirePaired(victim, "1.2.3.4", ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, REASON))
                .doesNotThrowAnyException();
    }

    private void lock(LoginAttemptLimiter limiter, String key) {
        for (int i = 0; i < 11; i++) {
            try {
                attempt(limiter, key);
            } catch (TooManyRequestsException expected) {
                // 11번째에 잠김
            }
        }
    }

    @Test
    @DisplayName("되돌리기는 0 아래로 내려가지 않는다 — 여러 번 되돌려 한도를 늘리지 못하게. 없는 키는 아무 일 없음")
    void refundStopsAtZero() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        limiter.refund("login-ip:nobody");
        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        assertThat(map).isEmpty();

        attempt(limiter, "login-ip:1.2.3.4");
        for (int i = 0; i < 5; i++) {
            limiter.refund("login-ip:1.2.3.4");
        }

        attempt(limiter, "login-ip:1.2.3.4", 10);
        assertThatThrownBy(() -> attempt(limiter, "login-ip:1.2.3.4")).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("null 키는 빈 키 하나로 세고 지울 수 있다 — NPE(500)가 나지 않게")
    void nullKey() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());

        assertThatCode(() -> attempt(limiter, null, 10)).doesNotThrowAnyException();
        assertThatThrownBy(() -> attempt(limiter, null)).isInstanceOf(TooManyRequestsException.class);
        // 빈 문자열과 같은 키
        assertThatThrownBy(() -> attempt(limiter, "  ")).isInstanceOf(TooManyRequestsException.class);
        limiter.recordSuccess(null);
        assertThatCode(() -> attempt(limiter, null)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("정리는 잠금이 풀리고 창보다 오래 쉰 키도 지운다")
    void purgesExpiredLocks() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        lock(limiter, "login:old@x.com");
        for (int i = 0; i < 10_000; i++) {
            limiter.acquire("password-reset:flood" + i + "@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        }

        // 잠금(10분)도 창(10분)도 지난 뒤
        clock.advance(Duration.ofMinutes(21));
        attempt(limiter, "login:trigger@x.com");

        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        assertThat(map).hasSize(1);
    }

    @Test
    @DisplayName("넘친 맵을 줄일 때 잠금이 이미 풀린 키는 버릴 수 있다")
    void evictsExpiredLockedKeys() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        lock(limiter, "login:expired@x.com");
        clock.advance(Duration.ofMinutes(11));

        for (int i = 0; i < LoginAttemptLimiter.HARD_LIMIT + 1; i++) {
            limiter.acquire("password-reset:flood" + i + "@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        }

        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        // 가장 오래 쉰 키가 잠금이 풀린 그 키
        assertThat(map.containsKey("login:expired@x.com")).isFalse();
    }

    @Test
    @DisplayName("재설정 마침의 지우기는 그 계정과 짝만 — 키를 대소문자·공백과 무관하게 맞춘다")
    void forgetWithPairsNormalizes() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        lock(limiter, "password-reset:a@x.com");
        limiter.acquire(LoginAttemptLimiter.pair("password-reset:a@x.com", "1.2.3.4"),
                ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");

        limiter.forgetWithPairs(" Password-Reset:A@X.com ");

        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        assertThat(map).isEmpty();
    }

    @Test
    @DisplayName("창은 첫 시도부터 딱 10분까지 — 10분째의 시도는 아직 같은 창, 그 뒤는 새 창")
    void windowEndsStrictlyAfterTenMinutes() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        attempt(limiter, "login:edge@x.com", 10);

        clock.advance(Duration.ofMinutes(10));
        assertThatThrownBy(() -> attempt(limiter, "login:edge@x.com")).isInstanceOf(TooManyRequestsException.class);

        LoginAttemptLimiter fresh = new LoginAttemptLimiter(clock);
        attempt(fresh, "login:edge@x.com", 10);
        clock.advance(Duration.ofMinutes(10).plusMillis(1));
        assertThatCode(() -> attempt(fresh, "login:edge@x.com")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("잠금이 끝나는 바로 그 순간의 시도는 새 창의 첫 시도다 — 10분 창도 하루 창도")
    void lockEndsExactlyAtLockedUntil() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        lock(limiter, "login:edge@x.com");
        clock.advance(Duration.ofMinutes(10));
        assertThatCode(() -> attempt(limiter, "login:edge@x.com")).doesNotThrowAnyException();

        Runnable invite = () -> limiter.acquireDaily("share-invite-day:1", 30, ErrorCode.SHARE_INVITE_DAILY_LIMIT, "하루 한도.");
        for (int i = 0; i < 30; i++) {
            invite.run();
        }
        assertThatThrownBy(invite::run).isInstanceOf(TooManyRequestsException.class);
        clock.advance(Duration.ofDays(1));
        assertThatCode(invite::run).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("10분 창의 잠금은 창 끝이 아니라 넘은 때부터 10분 — 창 중간에 넘어도 남은 시간은 10분")
    void lockRunsTenMinutesFromExceeding() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        attempt(limiter, "login:late@x.com");
        clock.advance(Duration.ofMinutes(5));
        attempt(limiter, "login:late@x.com", 9);

        assertThatThrownBy(() -> attempt(limiter, "login:late@x.com"))
                .isInstanceOfSatisfying(TooManyRequestsException.class, e -> assertThat(e.getRetryAfterMinutes()).isEqualTo(10));
        clock.advance(Duration.ofMinutes(9));
        assertThatThrownBy(() -> attempt(limiter, "login:late@x.com")).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("맵이 상한과 같으면 줄이지 않고, 하나 넘으면 정확히 9할까지 줄인다")
    void evictsOnlyAboveHardLimitDownToNinetyPercent() {
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(new MovableClock());
        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        for (int i = 0; i < LoginAttemptLimiter.HARD_LIMIT; i++) {
            limiter.acquire("password-reset:flood" + i + "@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        }
        assertThat(map).hasSize(LoginAttemptLimiter.HARD_LIMIT);

        limiter.acquire("password-reset:one-more@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        assertThat(map).hasSize(LoginAttemptLimiter.HARD_LIMIT * 9 / 10);
    }

    @Test
    @DisplayName("정리는 키가 정확히 만 개일 때부터 돌고, 창과 딱 같은 시간 쉰 키는 아직 남긴다")
    void purgeStartsAtThresholdAndKeepsExactWindow() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        for (int i = 0; i < 9_999; i++) {
            limiter.acquire("password-reset:flood" + i + "@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        }

        clock.advance(Duration.ofMinutes(10));
        attempt(limiter, "login:trigger@x.com");
        assertThat(map).hasSize(10_000);

        clock.advance(Duration.ofMinutes(1));
        attempt(limiter, "login:trigger2@x.com");
        assertThat(map).hasSize(2);
    }

    @Test
    @DisplayName("넘친 맵을 줄일 때 가장 오래 쉰 키라도 잠금 중이면 버리지 않는다")
    void evictionKeepsActiveLockEvenIfIdlest() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        lock(limiter, "login:victim@x.com");
        clock.advance(Duration.ofMillis(1));

        for (int i = 0; i < LoginAttemptLimiter.HARD_LIMIT + 1; i++) {
            limiter.acquire("password-reset:flood" + i + "@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        }

        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        assertThat(map.containsKey("login:victim@x.com")).isTrue();
        assertThatThrownBy(() -> attempt(limiter, "login:victim@x.com")).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    @DisplayName("정리는 키가 딱 만 개가 된 순간부터 돈다")
    void purgeRunsAtExactlyThreshold() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        for (int i = 0; i < 9_999; i++) {
            limiter.acquire("password-reset:flood" + i + "@x.com", ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.");
        }

        clock.advance(Duration.ofMinutes(11));
        attempt(limiter, "login:trigger@x.com");

        assertThat(map).hasSize(1);
    }

    @Test
    @DisplayName("키가 만 개보다 적으면 오래 쉰 키가 있어도 훑지 않는다 — 요청마다 맵 전체를 도는 부하를 피하려고")
    void smallMapIsNotPurged() {
        MovableClock clock = new MovableClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);
        Map<?, ?> map = (Map<?, ?>) ReflectionTestUtils.getField(limiter, "attempts");
        attempt(limiter, "login:old1@x.com");
        attempt(limiter, "login:old2@x.com");

        clock.advance(Duration.ofMinutes(11));
        attempt(limiter, "login:trigger@x.com");

        assertThat(map).hasSize(3);
    }
}
