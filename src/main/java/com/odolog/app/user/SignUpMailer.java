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
 * 가입 메일 둘. 확인 링크, 이미 가입된 주소면 로그인·재설정 안내
 * 재설정 메일과 같은 방식. 커밋 후 다른 스레드에서 발송, 실패는 로그로만
 */
@Component
public class SignUpMailer {

    private static final Logger log = LoggerFactory.getLogger(SignUpMailer.class);

    private final MailOutbox outbox;
    private final TaskExecutor taskExecutor;
    private final String baseUrl;
    private final String from;
    /** 발송 실패 시 링크를 로그에. 메일 설정 없는 로컬·E2E 용. 운영은 꺼짐(링크를 아는 사람이 그 주소로 가입) */
    private final boolean logLinkOnFailure;

    public SignUpMailer(MailOutbox outbox,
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
        outbox.requireCapacity(MailKind.SIGN_UP);
    }

    /** 가입 확인 링크. 즉시 반환 */
    public void sendVerification(String email, String token, int validHours, Language language) {
        String link = verificationLink(token);
        dispatch(composeVerification(email, token, validHours, language), email, link);
    }

    /** 이미 가입된 주소. 응답은 같게 두고 주인에게만 알림 */
    public void sendAlreadyRegistered(String email, Language language) {
        dispatch(composeAlreadyRegistered(email, language), email, null);
    }

    SimpleMailMessage composeVerification(String email, String token, int validHours, Language language) {
        String link = verificationLink(token);
        // switch 식. 언어가 늘면 여기서 컴파일이 깨져 빈 메일이 나가지 않음
        Mail mail = switch (language) {
            case EN -> new Mail(
                    "[OdoLog] Finish signing up",
                    """
                    Open the link below to set your password and finish signing up.

                    %s

                    The link works for %d hours and only once.
                    If you didn't ask for this, ignore this email. No account is created.
                    """.formatted(link, validHours));
            case KO -> new Mail(
                    "[오도로그] 가입을 마쳐 주세요",
                    """
                    아래 링크에서 비밀번호를 정하면 가입이 끝납니다.

                    %s

                    이 링크는 %d시간 동안만 쓸 수 있고, 한 번 쓰면 사라집니다.
                    본인이 요청한 것이 아니라면 이 메일을 무시하세요. 계정은 만들어지지 않습니다.
                    """.formatted(link, validHours));
            case JA -> new Mail(
                    "[OdoLog] 登録を完了してください",
                    """
                    下のリンクを開いてパスワードを設定すると、登録が完了します。

                    %s

                    このリンクは%d時間有効で、一度しか使えません。
                    心当たりがない場合は、このメールを無視してください。アカウントは作成されません。
                    """.formatted(link, validHours));
            case ZH -> new Mail(
                    "[OdoLog] 请完成注册",
                    """
                    打开下面的链接设置密码，即可完成注册。

                    %s

                    该链接 %d 小时内有效，且只能使用一次。
                    如果这不是你本人的操作，请忽略此邮件。不会创建账户。
                    """.formatted(link, validHours));
        };
        return message(email, mail);
    }

    SimpleMailMessage composeAlreadyRegistered(String email, Language language) {
        String login = baseUrl + "/login";
        String reset = baseUrl + "/forgot-password";
        Mail mail = switch (language) {
            case EN -> new Mail(
                    "[OdoLog] You already have an account",
                    """
                    Someone tried to sign up with this email, but it already has an account.

                    Log in: %s
                    Forgot your password? %s

                    If this wasn't you, ignore this email. Nothing has changed.
                    """.formatted(login, reset));
            case KO -> new Mail(
                    "[오도로그] 이미 가입된 주소입니다",
                    """
                    이 주소로 가입 요청이 들어왔지만, 이미 가입된 주소입니다.

                    로그인: %s
                    비밀번호를 잊었다면: %s

                    본인이 요청한 것이 아니라면 이 메일을 무시하세요. 바뀐 것은 없습니다.
                    """.formatted(login, reset));
            case JA -> new Mail(
                    "[OdoLog] このアドレスはすでに登録されています",
                    """
                    このアドレスで登録の申し込みがありましたが、すでに登録済みのアドレスです。

                    ログイン: %s
                    パスワードを忘れた場合: %s

                    心当たりがない場合は、このメールを無視してください。何も変更されていません。
                    """.formatted(login, reset));
            case ZH -> new Mail(
                    "[OdoLog] 该邮箱已注册",
                    """
                    有人用这个邮箱申请注册，但该邮箱已经注册过了。

                    登录：%s
                    忘记密码：%s

                    如果这不是你本人的操作，请忽略此邮件。没有任何更改。
                    """.formatted(login, reset));
        };
        return message(email, mail);
    }

    private SimpleMailMessage message(String email, Mail mail) {
        SimpleMailMessage message = new SimpleMailMessage();
        // from 은 MAIL_FROM, 없으면 로그인 이름. 둘 다 비면 메일 서버가 로그인 계정으로 채움
        if (!from.isBlank()) {
            message.setFrom(from);
        }
        message.setTo(email);
        message.setSubject(mail.subject());
        message.setText(mail.text());
        return message;
    }

    private record Mail(String subject, String text) {
    }

    private String verificationLink(String token) {
        return baseUrl + "/signup/complete?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
    }

    /** 트랜잭션 안이면 커밋 후 실행기로 */
    private void dispatch(SimpleMailMessage message, String email, String link) {
        Runnable delivery = () -> deliver(message, email, link);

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

    private void deliver(SimpleMailMessage message, String email, String link) {
        try {
            outbox.send(MailKind.SIGN_UP, message);
        } catch (RuntimeException e) {
            log.error("가입 메일 발송 실패. 메일 설정을 확인하세요.", e);
            // 주소를 같이 남김. E2E 가 자기 계정의 링크를 이 줄에서 찾음
            if (logLinkOnFailure && link != null) {
                log.warn("[개발용] 보내지 못한 가입 링크 ({}): {}", email, link);
            }
        }
    }
}
