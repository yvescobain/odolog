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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

/** 주소 변경 메일 넷의 받는 사람·내용·발송 시점 */
@ExtendWith(OutputCaptureExtension.class)
class EmailChangeMailerTest {

    private final JavaMailSender mailSender = mock(JavaMailSender.class);
    private final List<Runnable> queued = new ArrayList<>();
    private final EmailChangeMailer mailer =
            new EmailChangeMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "", false);

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    @DisplayName("트랜잭션 안이면 커밋 뒤에야 실행기에 넘긴다 — 롤백되면 메일도 없다")
    void waitsForCommit() {
        TransactionSynchronizationManager.initSynchronization();

        mailer.sendVerification("new@odolog.com", "token", 24, Language.KO);
        mailer.sendRequested("me@odolog.com", "new@odolog.com", Language.KO);
        assertThat(queued).isEmpty();

        TransactionSynchronizationManager.getSynchronizations()
                .forEach(TransactionSynchronization::afterCommit);
        assertThat(queued).hasSize(2);
    }

    @Test
    @DisplayName("링크는 새 주소로만, 확정 화면을 가리키고 토큰을 인코딩한다")
    void composesVerification() {
        SimpleMailMessage korean = mailer.composeVerification("new@odolog.com", "a+b", 24, Language.KO);

        assertThat(korean.getTo()).containsExactly("new@odolog.com");
        assertThat(korean.getSubject()).isEqualTo("[오도로그] 새 이메일 주소를 확인해 주세요");
        assertThat(korean.getText()).contains("http://localhost:5173/email-change/confirm?token=a%2Bb", "24시간");
    }

    @Test
    @DisplayName("옛 주소의 두 알림은 새 주소를 밝히고 링크를 싣지 않는다. 요청 알림은 재설정으로 막는 길을 알려 준다")
    void composesNotices() {
        SimpleMailMessage requested = mailer.composeRequested("me@odolog.com", "new@odolog.com", Language.KO);
        SimpleMailMessage changed = mailer.composeChanged("me@odolog.com", "new@odolog.com", Language.KO);

        assertThat(requested.getTo()).containsExactly("me@odolog.com");
        assertThat(requested.getText()).contains("new@odolog.com", "http://localhost:5173/forgot-password")
                .doesNotContain("token=");
        assertThat(changed.getTo()).containsExactly("me@odolog.com");
        assertThat(changed.getText()).contains("new@odolog.com").doesNotContain("token=");
    }

    @Test
    @DisplayName("모든 언어의 네 메일에 제목과 필요한 주소가 실린다")
    void composesEveryLanguage() {
        for (Language language : Language.values()) {
            SimpleMailMessage verification = mailer.composeVerification("new@odolog.com", "a+b", 24, language);
            SimpleMailMessage inUse = mailer.composeAddressInUse("taken@odolog.com", language);
            SimpleMailMessage requested = mailer.composeRequested("me@odolog.com", "new@odolog.com", language);
            SimpleMailMessage changed = mailer.composeChanged("me@odolog.com", "new@odolog.com", language);

            assertThat(verification.getText()).as(language.name())
                    .contains("24", "http://localhost:5173/email-change/confirm?token=a%2Bb");
            assertThat(inUse.getText()).as(language.name())
                    .contains("http://localhost:5173/login").doesNotContain("token=");
            assertThat(requested.getText()).as(language.name())
                    .contains("new@odolog.com", "http://localhost:5173/forgot-password");
            assertThat(changed.getText()).as(language.name()).contains("new@odolog.com");
            for (SimpleMailMessage message : List.of(verification, inUse, requested, changed)) {
                assertThat(message.getSubject()).as(language.name()).startsWith("[");
            }
        }
    }

    @Test
    @DisplayName("발송이 실패하면 개발 설정에서만 링크를 새 주소와 함께 로그에 남긴다")
    void logsLinkOnFailureOnlyWhenEnabled(CapturedOutput output) {
        doThrow(new MailSendException("SMTP 실패")).when(mailSender).send(any(SimpleMailMessage.class));
        EmailChangeMailer local = new EmailChangeMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "", true);

        mailer.sendVerification("off@odolog.com", "secret-off", 24, Language.KO);
        local.sendVerification("on@odolog.com", "secret-on", 24, Language.KO);
        queued.forEach(Runnable::run);

        assertThat(output.getOut())
                .contains("(on@odolog.com): http://localhost:5173/email-change/confirm?token=secret-on");
        assertThat(output.getOut()).doesNotContain("secret-off");
    }

    @Test
    @DisplayName("보내는 주소가 있으면 네 메일 모두 From 으로 싣는다")
    void fromAddress() {
        EmailChangeMailer withFrom = new EmailChangeMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "noreply@odolog.app", false);
        assertThat(withFrom.composeVerification("n@odolog.com", "t", 24, Language.KO).getFrom()).isEqualTo("noreply@odolog.app");
        assertThat(withFrom.composeAddressInUse("n@odolog.com", Language.KO).getFrom()).isEqualTo("noreply@odolog.app");
        assertThat(withFrom.composeRequested("o@odolog.com", "n@odolog.com", Language.KO).getFrom()).isEqualTo("noreply@odolog.app");
        assertThat(withFrom.composeChanged("o@odolog.com", "n@odolog.com", Language.KO).getFrom()).isEqualTo("noreply@odolog.app");
        assertThat(mailer.composeChanged("o@odolog.com", "n@odolog.com", Language.KO).getFrom()).isNull();
    }

    @Test
    @DisplayName("실행기가 돌면 네 메일을 각자의 주소로 보낸다 — 링크는 새 주소로, 알림은 옛 주소로")
    void deliversWhenRun() {
        mailer.sendVerification("new@odolog.com", "token", 24, Language.KO);
        mailer.sendAddressInUse("taken@odolog.com", Language.KO);
        mailer.sendRequested("old@odolog.com", "new@odolog.com", Language.KO);
        mailer.sendChanged("old@odolog.com", "new@odolog.com", Language.KO);
        queued.forEach(Runnable::run);

        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, times(4)).send(sent.capture());
        assertThat(sent.getAllValues()).extracting(message -> message.getTo()[0])
                .containsExactly("new@odolog.com", "taken@odolog.com", "old@odolog.com", "old@odolog.com");
    }

    @Test
    @DisplayName("링크 없는 알림이 실패하면 개발 설정이어도 링크 줄을 남기지 않는다")
    void noLinkLineForNotices(CapturedOutput output) {
        doThrow(new MailSendException("SMTP 실패")).when(mailSender).send(any(SimpleMailMessage.class));
        EmailChangeMailer local = new EmailChangeMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "", true);

        local.sendAddressInUse("taken@odolog.com", Language.KO);
        local.sendRequested("old@odolog.com", "new@odolog.com", Language.KO);
        local.sendChanged("old@odolog.com", "new@odolog.com", Language.KO);
        queued.forEach(Runnable::run);

        assertThat(output.getOut()).doesNotContain("[개발용]");
    }
}
