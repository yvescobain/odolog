package com.odolog.app.common.auth;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MailRequestLimiterTest {

    private Instant now = Instant.parse("2026-12-23T03:00:00Z");
    private final Clock clock = new Clock() {
        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    };
    private final MailRequestLimiter limiter = new MailRequestLimiter(new LoginAttemptLimiter(clock), 60, 30);

    @Test
    @DisplayName("같은 주소로는 1분이 지나야 다시. 다른 IP·대소문자로 바꿔도 같은 주소")
    void waitsOneMinutePerAddress() {
        limiter.acquire("signup", "a@example.com", "1.1.1.1");

        assertCode("signup", "A@example.com", "2.2.2.2", ErrorCode.MAIL_RESEND_WAIT);
        now = now.plusSeconds(59);
        assertCode("signup", "a@example.com", "1.1.1.1", ErrorCode.MAIL_RESEND_WAIT);
        now = now.plusSeconds(2);
        assertPasses("signup", "a@example.com", "1.1.1.1");
    }

    @Test
    @DisplayName("가입을 요청한 직후에도 비밀번호 재설정은 된다. 다른 주소도")
    void waitIsPerPurposeAndAddress() {
        limiter.acquire("signup", "a@example.com", "1.1.1.1");

        assertPasses("password-reset", "a@example.com", "1.1.1.1");
        assertPasses("signup", "b@example.com", "1.1.1.1");
    }

    @Test
    @DisplayName("한 IP 는 가입과 재설정을 합쳐 하루 30번. 다른 IP 는 상관없고 하루가 지나면 풀린다")
    void thirtyPerIpPerDay() {
        for (int i = 0; i < 30; i++) {
            limiter.acquire(i % 2 == 0 ? "signup" : "password-reset", "user" + i + "@example.com", "1.1.1.1");
            now = now.plus(Duration.ofMinutes(20));
        }

        assertCode("signup", "last@example.com", "1.1.1.1", ErrorCode.MAIL_REQUEST_DAILY_LIMIT);
        assertPasses("signup", "last@example.com", "2.2.2.2");
        now = now.plus(Duration.ofDays(1));
        assertPasses("signup", "again@example.com", "1.1.1.1");
    }

    @Test
    @DisplayName("1분 안에 여러 번 누른 것은 하루 횟수를 쓰지 않는다")
    void impatientClicksDoNotSpendTheDay() {
        limiter.acquire("signup", "a@example.com", "1.1.1.1");
        for (int i = 0; i < 50; i++) {
            assertCode("signup", "a@example.com", "1.1.1.1", ErrorCode.MAIL_RESEND_WAIT);
        }

        for (int i = 0; i < 29; i++) {
            limiter.acquire("signup", "user" + i + "@example.com", "1.1.1.1");
        }
        assertCode("signup", "last@example.com", "1.1.1.1", ErrorCode.MAIL_REQUEST_DAILY_LIMIT);
    }

    private void assertPasses(String purpose, String email, String ip) {
        assertThatCode(() -> limiter.acquire(purpose, email, ip)).doesNotThrowAnyException();
    }

    private void assertCode(String purpose, String email, String ip, ErrorCode code) {
        assertThatThrownBy(() -> limiter.acquire(purpose, email, ip))
                .isInstanceOf(TooManyRequestsException.class)
                .extracting("code").isEqualTo(code);
    }
}
