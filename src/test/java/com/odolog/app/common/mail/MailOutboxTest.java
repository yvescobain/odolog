package com.odolog.app.common.mail;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

/** 하루 메일 한도. 더하기가 DB 한 문장이라 진짜 DB 로 */
@SpringBootTest
class MailOutboxTest {

    private static final int LIMIT = 10;
    private static final int RESERVE = 3;

    @Autowired
    private MailSendCountRepository repository;
    @Autowired
    private PlatformTransactionManager transactionManager;

    private final JavaMailSender mailSender = mock(JavaMailSender.class);
    private final Instant start = Instant.parse("2026-12-23T03:30:00Z");

    @BeforeEach
    @AfterEach
    void clear() {
        repository.deleteAllInBatch();
    }

    @Test
    @DisplayName("가입은 예비분 앞에서 멈추고, 비밀번호 재설정은 마지막 통까지 간다")
    void reserveIsForExistingUsers() {
        MailOutbox outbox = at(start);
        send(outbox, MailKind.SIGN_UP, LIMIT - RESERVE);

        assertFull(outbox, MailKind.SIGN_UP);
        assertFull(outbox, MailKind.SHARE_INVITE);
        assertFull(outbox, MailKind.REMINDER);
        assertThatCode(() -> outbox.requireCapacity(MailKind.PASSWORD_RESET)).doesNotThrowAnyException();

        send(outbox, MailKind.PASSWORD_RESET, RESERVE);
        assertFull(outbox, MailKind.PASSWORD_RESET);
        verify(mailSender, times(LIMIT)).send(any(SimpleMailMessage.class));
    }

    @Test
    @DisplayName("앱을 다시 켜도 센 것이 남고, 하루가 지나면 다시 보낸다")
    void survivesRestartAndExpires() {
        send(at(start), MailKind.SIGN_UP, LIMIT - RESERVE);

        assertFull(at(start.plus(Duration.ofHours(23))), MailKind.SIGN_UP);
        assertThatCode(() -> at(start.plus(Duration.ofHours(26))).requireCapacity(MailKind.SIGN_UP))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("발송이 실패하거나 부르는 쪽이 되돌아가도 센 것은 남는다")
    void countsEvenWhenSendingFails() {
        doThrow(new MailSendException("끊김")).when(mailSender).send(any(SimpleMailMessage.class));

        assertThatThrownBy(() -> new TransactionTemplate(transactionManager).executeWithoutResult(
                status -> at(start).send(MailKind.SIGN_UP, new SimpleMailMessage())))
                .isInstanceOf(MailSendException.class);

        assertThat(repository.sumSentAfter(at(start, -2))).isEqualTo(1);
    }

    @Test
    @DisplayName("한꺼번에 몰려도 한도보다 많이 나가지 않는다")
    void concurrentSendsStopAtTheLimit() throws Exception {
        MailOutbox outbox = at(start);
        ExecutorService threads = Executors.newFixedThreadPool(8);
        CountDownLatch go = new CountDownLatch(1);
        for (int i = 0; i < 40; i++) {
            threads.execute(() -> {
                try {
                    go.await();
                    outbox.send(MailKind.PASSWORD_RESET, new SimpleMailMessage());
                } catch (Exception ignored) {
                    // 한도를 넘은 것
                }
            });
        }
        go.countDown();
        threads.shutdown();
        assertThat(threads.awaitTermination(30, TimeUnit.SECONDS)).isTrue();

        verify(mailSender, times(LIMIT)).send(any(SimpleMailMessage.class));
    }

    private MailOutbox at(Instant instant) {
        return new MailOutbox(mailSender, repository, transactionManager, LIMIT, RESERVE,
                Clock.fixed(instant, ZoneId.of("Asia/Seoul")));
    }

    private static java.time.LocalDateTime at(Instant instant, int hours) {
        return java.time.LocalDateTime.ofInstant(instant, ZoneId.of("Asia/Seoul")).plusHours(hours);
    }

    private void send(MailOutbox outbox, MailKind kind, int count) {
        for (int i = 0; i < count; i++) {
            outbox.send(kind, new SimpleMailMessage());
        }
    }

    private void assertFull(MailOutbox outbox, MailKind kind) {
        assertThatThrownBy(() -> outbox.requireCapacity(kind))
                .isInstanceOf(TooManyRequestsException.class)
                .extracting("code").isEqualTo(ErrorCode.MAIL_DAILY_LIMIT);
        assertThatThrownBy(() -> outbox.send(kind, new SimpleMailMessage()))
                .isInstanceOf(IllegalStateException.class);
    }
}
