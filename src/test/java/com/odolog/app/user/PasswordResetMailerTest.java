package com.odolog.app.user;

import com.odolog.app.common.mail.MailOutboxes;
import com.odolog.app.user.domain.Language;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** 발송 시점과 스레드. 요청 스레드에서 보내면 응답 시간 차이 발생 */
@ExtendWith(OutputCaptureExtension.class)
class PasswordResetMailerTest {

    private final JavaMailSender mailSender = mock(JavaMailSender.class);
    // 실행 대기열만 수집. 요청 스레드 미발송 확인용
    private final List<Runnable> queued = new ArrayList<>();
    private final PasswordResetMailer mailer =
            new PasswordResetMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "", false);

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    @DisplayName("요청 스레드에서 보내지 않고 실행기에 넘긴다")
    void handsOffToExecutor() {
        mailer.send("me@odolog.com", "token", 30, Language.KO);

        verify(mailSender, never()).send(any(SimpleMailMessage.class));
        assertThat(queued).hasSize(1);

        queued.get(0).run();
        verify(mailSender).send(any(SimpleMailMessage.class));
    }

    @Test
    @DisplayName("트랜잭션 안이면 커밋 뒤에야 넘긴다")
    void waitsForCommit() {
        TransactionSynchronizationManager.initSynchronization();

        mailer.send("me@odolog.com", "token", 30, Language.KO);
        assertThat(queued).isEmpty();

        TransactionSynchronizationManager.getSynchronizations()
                .forEach(TransactionSynchronization::afterCommit);
        assertThat(queued).hasSize(1);
    }

    @Test
    @DisplayName("발송이 실패해도 예외가 밖으로 나가지 않는다")
    void swallowsDeliveryFailure() {
        doThrow(new MailSendException("SMTP 실패")).when(mailSender).send(any(SimpleMailMessage.class));

        mailer.send("me@odolog.com", "token", 30, Language.KO);

        assertThatCode(() -> queued.get(0).run()).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("받는 사람의 언어로 쓴다 — 링크는 언어와 무관하게 같다")
    void composesInRecipientLanguage() {
        SimpleMailMessage english = mailer.compose("me@odolog.com", "a+b", 30, Language.EN);
        SimpleMailMessage korean = mailer.compose("me@odolog.com", "a+b", 30, Language.KO);

        assertThat(english.getSubject()).isEqualTo("[OdoLog] Reset your password");
        assertThat(english.getText()).contains("30 minutes");
        assertThat(korean.getSubject()).isEqualTo("[오도로그] 비밀번호 재설정");
        // 토큰의 + 는 인코딩. 안 하면 링크에서 공백으로 읽힘
        assertThat(english.getText()).contains("http://localhost:5173/reset-password?token=a%2Bb");
        assertThat(korean.getText()).contains("http://localhost:5173/reset-password?token=a%2Bb");
    }

    @Test
    @DisplayName("모든 언어의 메일에 유효 시간과 재설정 링크가 실린다")
    void composesEveryLanguage() {
        for (Language language : Language.values()) {
            SimpleMailMessage message = mailer.compose("me@odolog.com", "a+b", 30, language);

            assertThat(message.getSubject()).as(language.name()).isNotBlank();
            assertThat(message.getText()).as(language.name())
                    .contains("30", "http://localhost:5173/reset-password?token=a%2Bb");
        }
    }

    @Test
    @DisplayName("발송이 실패하면 개발 설정에서만 링크를 로그에 남긴다 — 운영은 토큰이 로그에 남지 않게")
    void logsLinkOnFailureOnlyWhenEnabled(CapturedOutput output) {
        doThrow(new MailSendException("SMTP 실패")).when(mailSender).send(any(SimpleMailMessage.class));
        PasswordResetMailer local =
                new PasswordResetMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "", true);

        mailer.send("me@odolog.com", "secret-off", 30, Language.KO);
        local.send("me@odolog.com", "secret-on", 30, Language.KO);
        queued.forEach(Runnable::run);

        assertThat(output.getOut()).contains("/reset-password?token=secret-on");
        assertThat(output.getOut()).doesNotContain("secret-off");
    }

    @Test
    @DisplayName("보내는 주소가 있으면 From 으로 싣고, 실행기가 돌면 그 주소로 보낸다")
    void fromAddressAndDelivery() {
        PasswordResetMailer withFrom = new PasswordResetMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "noreply@odolog.app", false);
        assertThat(withFrom.compose("a@odolog.com", "t", 30, Language.KO).getFrom()).isEqualTo("noreply@odolog.app");
        assertThat(mailer.compose("a@odolog.com", "t", 30, Language.KO).getFrom()).isNull();

        withFrom.send("a@odolog.com", "t", 30, Language.KO);
        queued.forEach(Runnable::run);
        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(sent.capture());
        assertThat(sent.getValue().getTo()).containsExactly("a@odolog.com");
        assertThat(sent.getValue().getFrom()).isEqualTo("noreply@odolog.app");
    }
}
