package com.odolog.app.share;

import com.odolog.app.common.mail.MailOutboxes;
import com.odolog.app.user.domain.Language;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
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
import static org.mockito.Mockito.verify;

/** 공유 초대 메일의 받는 사람·내용·발송 시점·실패 처리 */
@ExtendWith(OutputCaptureExtension.class)
class VehicleInvitationMailerTest {

    private static final String LINK = "http://localhost:5173/vehicle-invitations/accept?token=a%2Bb";

    private final JavaMailSender mailSender = mock(JavaMailSender.class);
    private final List<Runnable> queued = new ArrayList<>();

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    private VehicleInvitationMailer mailer(String from, boolean logLink) {
        return new VehicleInvitationMailer(MailOutboxes.unlimited(mailSender), queued::add, "http://localhost:5173", from, logLink);
    }

    @Test
    @DisplayName("한국어 메일은 주인 닉네임·차 이름·수락 링크·유효 일수를 싣는다")
    void composesKorean() {
        SimpleMailMessage message = mailer("", false)
                .compose("friend@odolog.com", LINK, "주인", "현대 아반떼", 7, Language.KO);

        assertThat(message.getTo()).containsExactly("friend@odolog.com");
        assertThat(message.getSubject()).isEqualTo("[오도로그] 차량 공유 초대");
        assertThat(message.getText()).contains("주인 님", "현대 아반떼", LINK, "7일");
        assertThat(message.getFrom()).isNull();
    }

    @Test
    @DisplayName("모든 언어의 메일 본문에 닉네임·차 이름·링크·일수가 실리고, 제목에는 사용자가 정한 글이 없다")
    void composesEveryLanguage() {
        for (Language language : Language.values()) {
            SimpleMailMessage message = mailer("", false)
                    .compose("friend@odolog.com", LINK, "Owner", "Kia Ray", 7, language);

            // 제목에 닉네임을 실으면 우리 주소로 나가는 피싱 문구가 됨
            assertThat(message.getSubject()).as(language.name()).doesNotContain("Owner", "Kia Ray");
            assertThat(message.getText()).as(language.name()).contains("Owner", "Kia Ray", LINK, "7");
        }
    }

    @Test
    @DisplayName("보내는 주소가 있으면 From 으로 싣는다")
    void setsFrom() {
        SimpleMailMessage message = mailer("no-reply@odolog.app", false)
                .compose("friend@odolog.com", LINK, "주인", "차", 7, Language.EN);

        assertThat(message.getFrom()).isEqualTo("no-reply@odolog.app");
    }

    @Test
    @DisplayName("토큰은 링크에 URL 인코딩되어 실리고, 트랜잭션 밖이면 바로 실행기에 넘긴다")
    void sendsImmediatelyOutsideTransaction() {
        mailer("", false).sendInvitation("friend@odolog.com", "a+b", "주인", "차", 7, Language.KO);

        assertThat(queued).hasSize(1);
        queued.get(0).run();
        verify(mailSender).send(org.mockito.ArgumentMatchers.<SimpleMailMessage>argThat(
                message -> message.getText().contains(LINK)));
    }

    @Test
    @DisplayName("트랜잭션 안이면 커밋 뒤에야 실행기에 넘긴다 — 롤백되면 메일도 없다")
    void waitsForCommit() {
        TransactionSynchronizationManager.initSynchronization();

        mailer("", false).sendInvitation("friend@odolog.com", "token", "주인", "차", 7, Language.KO);
        assertThat(queued).isEmpty();

        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
        assertThat(queued).hasSize(1);
    }

    @Test
    @DisplayName("발송이 실패해도 예외를 던지지 않고, 개발용 설정일 때만 링크를 로그에 남긴다")
    void failureIsLoggedOnly(CapturedOutput output) {
        doThrow(new MailSendException("down")).when(mailSender).send(any(SimpleMailMessage.class));

        mailer("", false).sendInvitation("quiet@odolog.com", "secret-token", "주인", "차", 7, Language.KO);
        queued.remove(0).run();
        assertThat(output.getOut()).contains("공유 초대 메일 발송 실패").doesNotContain("secret-token");

        mailer("", true).sendInvitation("loud@odolog.com", "dev-token", "주인", "차", 7, Language.KO);
        queued.remove(0).run();
        assertThat(output.getOut()).contains("보내지 못한 공유 초대 링크 (loud@odolog.com)", "dev-token");
    }
}
