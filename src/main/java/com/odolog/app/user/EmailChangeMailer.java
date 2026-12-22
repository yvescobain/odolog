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
 * 주소 변경 메일 넷. 새 주소엔 확인 링크 또는 이미 쓰는 주소 안내, 옛 주소엔 요청·완료 알림
 * 가입 메일과 같은 방식. 커밋 후 다른 스레드에서 발송, 실패는 로그로만
 */
@Component
public class EmailChangeMailer {

    private static final Logger log = LoggerFactory.getLogger(EmailChangeMailer.class);

    private final MailOutbox outbox;
    private final TaskExecutor taskExecutor;
    private final String baseUrl;
    private final String from;
    /** 발송 실패 시 링크를 로그에. 메일 설정 없는 로컬·E2E 용. 운영은 꺼짐 */
    private final boolean logLinkOnFailure;

    public EmailChangeMailer(MailOutbox outbox,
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
        outbox.requireCapacity(MailKind.EMAIL_CHANGE);
    }

    /** 새 주소로 확인 링크 */
    public void sendVerification(String newEmail, String token, int validHours, Language language) {
        dispatch(composeVerification(newEmail, token, validHours, language), newEmail, confirmLink(token));
    }

    /** 새 주소가 이미 다른 계정의 것. 응답은 같게 두고 그 주소의 주인에게만 알림 */
    public void sendAddressInUse(String newEmail, Language language) {
        dispatch(composeAddressInUse(newEmail, language), newEmail, null);
    }

    /** 옛 주소로 요청 알림. 본인이 아니면 재설정으로 막을 수 있게 */
    public void sendRequested(String oldEmail, String newEmail, Language language) {
        dispatch(composeRequested(oldEmail, newEmail, language), oldEmail, null);
    }

    /** 옛 주소로 완료 알림 */
    public void sendChanged(String oldEmail, String newEmail, Language language) {
        dispatch(composeChanged(oldEmail, newEmail, language), oldEmail, null);
    }

    SimpleMailMessage composeVerification(String newEmail, String token, int validHours, Language language) {
        String link = confirmLink(token);
        // switch 식. 언어가 늘면 여기서 컴파일이 깨져 빈 메일이 나가지 않음
        Mail mail = switch (language) {
            case EN -> new Mail(
                    "[OdoLog] Confirm your new email",
                    """
                    Open the link below to make this your OdoLog email.

                    %s

                    The link works for %d hours and only once.
                    If you didn't ask for this, ignore this email. Nothing changes.
                    """.formatted(link, validHours));
            case KO -> new Mail(
                    "[오도로그] 새 이메일 주소를 확인해 주세요",
                    """
                    아래 링크를 열면 오도로그 계정의 이메일 주소가 이 주소로 바뀝니다.

                    %s

                    이 링크는 %d시간 동안만 쓸 수 있고, 한 번 쓰면 사라집니다.
                    본인이 요청한 것이 아니라면 이 메일을 무시하세요. 바뀌는 것은 없습니다.
                    """.formatted(link, validHours));
            case JA -> new Mail(
                    "[OdoLog] 新しいメールアドレスを確認してください",
                    """
                    下のリンクを開くと、OdoLog アカウントのメールアドレスがこのアドレスに変わります。

                    %s

                    このリンクは%d時間有効で、一度しか使えません。
                    心当たりがない場合は、このメールを無視してください。何も変わりません。
                    """.formatted(link, validHours));
            case ZH -> new Mail(
                    "[OdoLog] 请确认新的邮箱地址",
                    """
                    打开下面的链接，OdoLog 账户的邮箱地址就会改为这个地址。

                    %s

                    该链接 %d 小时内有效，且只能使用一次。
                    如果这不是你本人的操作，请忽略此邮件。不会有任何更改。
                    """.formatted(link, validHours));
        };
        return message(newEmail, mail);
    }

    SimpleMailMessage composeAddressInUse(String newEmail, Language language) {
        String login = baseUrl + "/login";
        Mail mail = switch (language) {
            case EN -> new Mail(
                    "[OdoLog] This email already has an account",
                    """
                    Someone asked to move an OdoLog account to this email, but this email already has its own account, so nothing changed.

                    Log in: %s

                    If this wasn't you, ignore this email.
                    """.formatted(login));
            case KO -> new Mail(
                    "[오도로그] 이미 가입된 주소입니다",
                    """
                    다른 오도로그 계정의 이메일 주소를 이 주소로 바꾸려는 요청이 들어왔지만, 이 주소로 가입된 계정이 이미 있어 바꾸지 않았습니다.

                    로그인: %s

                    본인이 요청한 것이 아니라면 이 메일을 무시하세요.
                    """.formatted(login));
            case JA -> new Mail(
                    "[OdoLog] このアドレスはすでに登録されています",
                    """
                    別の OdoLog アカウントのメールアドレスをこのアドレスに変更する申し込みがありましたが、このアドレスのアカウントがすでにあるため変更しませんでした。

                    ログイン: %s

                    心当たりがない場合は、このメールを無視してください。
                    """.formatted(login));
            case ZH -> new Mail(
                    "[OdoLog] 该邮箱已注册",
                    """
                    有人申请把另一个 OdoLog 账户的邮箱改为这个地址，但这个地址已经有自己的账户，所以没有更改。

                    登录：%s

                    如果这不是你本人的操作，请忽略此邮件。
                    """.formatted(login));
        };
        return message(newEmail, mail);
    }

    SimpleMailMessage composeRequested(String oldEmail, String newEmail, Language language) {
        String reset = baseUrl + "/forgot-password";
        Mail mail = switch (language) {
            case EN -> new Mail(
                    "[OdoLog] Email change requested",
                    """
                    Someone asked to change your OdoLog email to %s. It changes only after the link sent to that address is opened.

                    If this wasn't you, your password may be known to someone else. Reset it now; resetting also cancels the change.
                    %s
                    """.formatted(newEmail, reset));
            case KO -> new Mail(
                    "[오도로그] 이메일 주소 변경 요청",
                    """
                    오도로그 계정의 이메일 주소를 %s(으)로 바꾸는 요청이 들어왔습니다. 그 주소로 보낸 링크를 열어야 바뀝니다.

                    본인이 요청한 것이 아니라면 비밀번호가 새어 나갔을 수 있습니다. 지금 비밀번호를 재설정하세요. 재설정하면 진행 중인 주소 변경도 취소됩니다.
                    %s
                    """.formatted(newEmail, reset));
            case JA -> new Mail(
                    "[OdoLog] メールアドレス変更の申し込み",
                    """
                    OdoLog アカウントのメールアドレスを %s に変更する申し込みがありました。そのアドレスに送ったリンクを開くと変更されます。

                    心当たりがない場合は、パスワードが他人に知られている可能性があります。今すぐパスワードを再設定してください。再設定すると、進行中の変更も取り消されます。
                    %s
                    """.formatted(newEmail, reset));
            case ZH -> new Mail(
                    "[OdoLog] 邮箱地址更改申请",
                    """
                    有人申请把你的 OdoLog 账户邮箱改为 %s。只有打开发往该地址的链接后才会更改。

                    如果这不是你本人的操作，你的密码可能已被他人知道。请立即重置密码，重置后正在进行的更改也会取消。
                    %s
                    """.formatted(newEmail, reset));
        };
        return message(oldEmail, mail);
    }

    SimpleMailMessage composeChanged(String oldEmail, String newEmail, Language language) {
        Mail mail = switch (language) {
            case EN -> new Mail(
                    "[OdoLog] Your email was changed",
                    """
                    Your OdoLog email is now %s. You can no longer log in with this address, and OdoLog emails will go to the new one.

                    If this wasn't you, someone else may be using your account.
                    """.formatted(newEmail));
            case KO -> new Mail(
                    "[오도로그] 이메일 주소가 바뀌었습니다",
                    """
                    오도로그 계정의 이메일 주소가 %s(으)로 바뀌었습니다. 이제 이 주소로는 로그인할 수 없고, 오도로그 메일은 새 주소로 갑니다.

                    본인이 바꾼 것이 아니라면 다른 사람이 계정을 쓰고 있을 수 있습니다.
                    """.formatted(newEmail));
            case JA -> new Mail(
                    "[OdoLog] メールアドレスが変更されました",
                    """
                    OdoLog アカウントのメールアドレスが %s に変更されました。今後このアドレスではログインできず、OdoLog からのメールは新しいアドレスに届きます。

                    心当たりがない場合は、他の人がアカウントを使っている可能性があります。
                    """.formatted(newEmail));
            case ZH -> new Mail(
                    "[OdoLog] 邮箱地址已更改",
                    """
                    你的 OdoLog 账户邮箱已改为 %s。今后无法再用这个地址登录，OdoLog 的邮件会发往新地址。

                    如果这不是你本人的操作，可能有其他人正在使用你的账户。
                    """.formatted(newEmail));
        };
        return message(oldEmail, mail);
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

    private String confirmLink(String token) {
        return baseUrl + "/email-change/confirm?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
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
            outbox.send(MailKind.EMAIL_CHANGE, message);
        } catch (RuntimeException e) {
            log.error("주소 변경 메일 발송 실패. 메일 설정을 확인하세요.", e);
            // 새 주소를 같이 남김. E2E 가 자기 링크를 이 줄에서 찾음
            if (logLinkOnFailure && link != null) {
                log.warn("[개발용] 보내지 못한 주소 변경 링크 ({}): {}", email, link);
            }
        }
    }
}
