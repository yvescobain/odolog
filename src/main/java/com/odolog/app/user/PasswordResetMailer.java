package com.odolog.app.user;

import com.odolog.app.common.mail.MailKind;
import com.odolog.app.common.mail.MailOutbox;
import com.odolog.app.user.domain.Language;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.task.TaskExecutionAutoConfiguration;
import org.springframework.core.task.TaskExecutor;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * 재설정 링크 발송. 링크는 프런트 주소
 * 커밋 후 다른 스레드에서 발송. 응답 시간 차이 방지, 롤백 시 미발송
 */
@Component
public class PasswordResetMailer {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetMailer.class);

    private final MailOutbox outbox;
    private final TaskExecutor taskExecutor;
    private final String baseUrl;
    private final String from;
    /** 발송 실패 시 링크를 로그에. 메일 설정 없는 로컬 확인용. 운영은 꺼짐(토큰이 로그에 남음) */
    private final boolean logLinkOnFailure;

    // 실행기는 이름으로. TaskExecutor 타입 빈이 여럿이면 매개변수 이름이 우연히 맞아야 주입됨
    public PasswordResetMailer(MailOutbox outbox,
                               @Qualifier(TaskExecutionAutoConfiguration.APPLICATION_TASK_EXECUTOR_BEAN_NAME) TaskExecutor taskExecutor,
                               @Value("${odolog.app.base-url}") String baseUrl,
                               @Value("${odolog.mail.from:${spring.mail.username:}}") String from,
                               @Value("${odolog.mail.log-link-on-failure:false}") boolean logLinkOnFailure) {
        this.outbox = outbox;
        this.taskExecutor = taskExecutor;
        this.baseUrl = baseUrl;
        this.from = from;
        this.logLinkOnFailure = logLinkOnFailure;
    }

    /** 서비스 전체의 하루 한도. 가득 찼으면 429. 요청을 받을 때 먼저 */
    public void requireCapacity() {
        outbox.requireCapacity(MailKind.PASSWORD_RESET);
    }

    /** 즉시 반환. 실패는 로그로만 */
    public void send(String email, String token, int validMinutes, Language language) {
        SimpleMailMessage message = compose(email, token, validMinutes, language);

        Runnable delivery = () -> deliver(message, link(token));

        // 트랜잭션 안이면 커밋 후 발송
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    taskExecutor.execute(delivery);
                }
            });
        } else {
            taskExecutor.execute(delivery);
        }
    }

    /** 받는 사람의 언어로 제목·본문. 발송과 분리해 테스트 가능 */
    SimpleMailMessage compose(String email, String token, int validMinutes, Language language) {
        SimpleMailMessage message = new SimpleMailMessage();
        // from 은 MAIL_FROM, 없으면 로그인 이름. 둘 다 비면 메일 서버가 로그인 계정으로 채움
        if (!from.isBlank()) {
            message.setFrom(from);
        }
        message.setTo(email);

        String link = link(token);
        // switch 식. 언어가 늘면 여기서 컴파일이 깨져 제목·본문이 빈 메일이 나가지 않음
        Mail mail = switch (language) {
            case EN -> new Mail(
                    "[OdoLog] Reset your password",
                    """
                    Use the link below to set a new password.

                    %s

                    The link works for %d minutes and only once.
                    If you didn't ask for this, ignore this email. Your password stays the same.
                    """.formatted(link, validMinutes));
            case KO -> new Mail(
                    "[오도로그] 비밀번호 재설정",
                    """
                    아래 링크에서 새 비밀번호를 설정하세요.

                    %s

                    이 링크는 %d분 동안만 쓸 수 있고, 한 번 쓰면 사라집니다.
                    본인이 요청한 것이 아니라면 이 메일을 무시하세요. 비밀번호는 그대로입니다.
                    """.formatted(link, validMinutes));
            case JA -> new Mail(
                    "[OdoLog] パスワードの再設定",
                    """
                    下のリンクから新しいパスワードを設定してください。

                    %s

                    このリンクは%d分間有効で、一度しか使えません。
                    心当たりがない場合は、このメールを無視してください。パスワードは変わりません。
                    """.formatted(link, validMinutes));
            case ZH -> new Mail(
                    "[OdoLog] 重置密码",
                    """
                    请通过下面的链接设置新密码。

                    %s

                    该链接 %d 分钟内有效，且只能使用一次。
                    如果这不是你本人的操作，请忽略此邮件。密码不会改变。
                    """.formatted(link, validMinutes));
        };
        message.setSubject(mail.subject());
        message.setText(mail.text());
        return message;
    }

    private record Mail(String subject, String text) {
    }

    private String link(String token) {
        return baseUrl + "/reset-password?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
    }

    private void deliver(SimpleMailMessage message, String link) {
        try {
            outbox.send(MailKind.PASSWORD_RESET, message);
        } catch (RuntimeException e) {
            // 메일 설정 문제는 운영 쪽 확인 사항
            log.error("비밀번호 재설정 메일 발송 실패. 메일 설정을 확인하세요.", e);
            if (logLinkOnFailure) {
                log.warn("[개발용] 보내지 못한 재설정 링크: {}", link);
            }
        }
    }
}
