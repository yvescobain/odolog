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
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

/** 가입 메일 둘의 내용과 발송 시점. 요청 스레드에서 보내면 응답 시간 차이 발생 */
@ExtendWith(OutputCaptureExtension.class)
class SignUpMailerTest {

    private final JavaMailSender mailSender = mock(JavaMailSender.class);
    private final List<Runnable> queued = new ArrayList<>();
    private final SignUpMailer mailer =
            new SignUpMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "", false);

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
        mailer.sendAlreadyRegistered("me@odolog.com", Language.KO);
        assertThat(queued).isEmpty();

        TransactionSynchronizationManager.getSynchronizations()
                .forEach(TransactionSynchronization::afterCommit);
        assertThat(queued).hasSize(2);
        verify(mailSender, never()).send(any(SimpleMailMessage.class));
    }

    @Test
    @DisplayName("발송이 실패해도 예외가 밖으로 나가지 않는다")
    void swallowsDeliveryFailure() {
        doThrow(new MailSendException("SMTP 실패")).when(mailSender).send(any(SimpleMailMessage.class));

        mailer.sendVerification("new@odolog.com", "token", 24, Language.KO);

        assertThatCode(() -> queued.get(0).run()).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("확인 메일은 받는 사람의 언어로 쓰고 링크는 가입 완료 화면이다")
    void composesVerification() {
        SimpleMailMessage english = mailer.composeVerification("new@odolog.com", "a+b", 24, Language.EN);
        SimpleMailMessage korean = mailer.composeVerification("new@odolog.com", "a+b", 24, Language.KO);

        assertThat(english.getSubject()).isEqualTo("[OdoLog] Finish signing up");
        assertThat(english.getText()).contains("24 hours");
        assertThat(korean.getSubject()).isEqualTo("[오도로그] 가입을 마쳐 주세요");
        assertThat(korean.getText()).contains("24시간");
        // 토큰의 + 는 인코딩. 안 하면 링크에서 공백으로 읽힘
        assertThat(english.getText()).contains("http://localhost:5173/signup/complete?token=a%2Bb");
        assertThat(korean.getTo()).containsExactly("new@odolog.com");
    }

    @Test
    @DisplayName("모든 언어의 메일에 그 언어의 제목과 유효 시간, 가입 링크·로그인 주소가 실린다")
    void composesEveryLanguage() {
        for (Language language : Language.values()) {
            SimpleMailMessage verification = mailer.composeVerification("new@odolog.com", "a+b", 24, language);
            SimpleMailMessage already = mailer.composeAlreadyRegistered("me@odolog.com", language);

            assertThat(verification.getSubject()).as(language.name()).startsWith("[").isNotBlank();
            assertThat(verification.getText()).as(language.name())
                    .contains("24", "http://localhost:5173/signup/complete?token=a%2Bb");
            assertThat(already.getText()).as(language.name())
                    .contains("http://localhost:5173/login", "http://localhost:5173/forgot-password");
        }
    }

    @Test
    @DisplayName("이미 가입된 주소의 안내 메일에는 가입 링크가 없고 로그인·재설정으로 안내한다")
    void composesAlreadyRegistered() {
        SimpleMailMessage korean = mailer.composeAlreadyRegistered("me@odolog.com", Language.KO);

        assertThat(korean.getSubject()).isEqualTo("[오도로그] 이미 가입된 주소입니다");
        assertThat(korean.getText()).contains("http://localhost:5173/login", "http://localhost:5173/forgot-password");
        assertThat(korean.getText()).doesNotContain("token=");
    }

    @Test
    @DisplayName("발송이 실패하면 개발 설정에서만 링크를 주소와 함께 로그에 남긴다")
    void logsLinkOnFailureOnlyWhenEnabled(CapturedOutput output) {
        doThrow(new MailSendException("SMTP 실패")).when(mailSender).send(any(SimpleMailMessage.class));
        SignUpMailer local = new SignUpMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "", true);

        mailer.sendVerification("off@odolog.com", "secret-off", 24, Language.KO);
        local.sendVerification("on@odolog.com", "secret-on", 24, Language.KO);
        queued.forEach(Runnable::run);

        assertThat(output.getOut()).contains("(on@odolog.com): http://localhost:5173/signup/complete?token=secret-on");
        assertThat(output.getOut()).doesNotContain("secret-off");
    }

    @Test
    @DisplayName("보내는 주소가 있으면 From 으로 싣고, 없으면 비워 메일 서버가 채운다")
    void fromAddress() {
        SignUpMailer withFrom = new SignUpMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "noreply@odolog.app", false);
        assertThat(withFrom.composeVerification("a@odolog.com", "t", 24, Language.KO).getFrom()).isEqualTo("noreply@odolog.app");
        assertThat(withFrom.composeAlreadyRegistered("a@odolog.com", Language.EN).getFrom()).isEqualTo("noreply@odolog.app");
        assertThat(mailer.composeVerification("a@odolog.com", "t", 24, Language.KO).getFrom()).isNull();
    }

    @Test
    @DisplayName("실행기가 돌면 메일을 실제로 보낸다 — 받는 사람은 그 주소 하나")
    void deliversWhenRun() {
        mailer.sendVerification("new@odolog.com", "token", 24, Language.KO);
        mailer.sendAlreadyRegistered("me@odolog.com", Language.KO);
        queued.forEach(Runnable::run);

        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, times(2)).send(sent.capture());
        assertThat(sent.getAllValues()).extracting(message -> message.getTo()[0])
                .containsExactly("new@odolog.com", "me@odolog.com");
    }

    @Test
    @DisplayName("링크 없는 안내 메일이 실패하면 개발 설정이어도 링크 줄을 남기지 않는다")
    void noLinkLineForNotice(CapturedOutput output) {
        doThrow(new MailSendException("SMTP 실패")).when(mailSender).send(any(SimpleMailMessage.class));
        SignUpMailer local = new SignUpMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", "", true);

        local.sendAlreadyRegistered("taken@odolog.com", Language.KO);
        queued.forEach(Runnable::run);

        assertThat(output.getOut()).contains("가입 메일 발송 실패").doesNotContain("[개발용]");
    }
}
