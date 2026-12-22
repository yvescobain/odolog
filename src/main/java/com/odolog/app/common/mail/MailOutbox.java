package com.odolog.app.common.mail;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

/**
 * 모든 메일이 나가는 문. 최근 24시간에 보낸 수가 한도에 닿으면 보내지 않음
 * Gmail 은 하루 한도(약 500통)를 넘기면 계정의 발송을 하루 막음. 그 전에 스스로 멈춤
 * 마지막 예비분은 비밀번호 재설정·주소 변경만. 가입 요청이 쏟아져도 쓰던 사람은 비밀번호를 찾을 수 있게
 */
@Component
public class MailOutbox {

    private static final Logger log = LoggerFactory.getLogger(MailOutbox.class);

    private final JavaMailSender mailSender;
    private final MailSendCountRepository countRepository;
    private final TransactionTemplate newTransaction;
    private final int dailyLimit;
    private final int reserve;
    private final Clock clock;

    @Autowired
    public MailOutbox(JavaMailSender mailSender,
                      MailSendCountRepository countRepository,
                      PlatformTransactionManager transactionManager,
                      @Value("${odolog.mail.daily-limit:400}") int dailyLimit,
                      @Value("${odolog.mail.daily-reserve:100}") int reserve) {
        this(mailSender, countRepository, transactionManager, dailyLimit, reserve, Clock.systemDefaultZone());
    }

    MailOutbox(JavaMailSender mailSender, MailSendCountRepository countRepository,
               PlatformTransactionManager transactionManager, int dailyLimit, int reserve, Clock clock) {
        this.mailSender = mailSender;
        this.countRepository = countRepository;
        this.newTransaction = new TransactionTemplate(transactionManager);
        // 부르는 쪽이 되돌아가도 보낸 메일은 보낸 것
        this.newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.dailyLimit = dailyLimit;
        this.reserve = reserve;
        this.clock = clock;
    }

    /** 요청을 받을 때 먼저 확인. 가득 찼으면 429. 받는 주소와 무관하게 같은 답이라 가입 여부가 새지 않음 */
    public void requireCapacity(MailKind kind) {
        if (isFull(kind)) {
            throw new TooManyRequestsException(ErrorCode.MAIL_DAILY_LIMIT,
                    "오늘 보낼 수 있는 메일을 모두 보냈습니다.", ChronoUnit.DAYS.getDuration().toMinutes());
        }
    }

    /** 세고 보냄. 가득 찼거나 발송에 실패하면 예외. 알리는 일은 부르는 메일러 몫 */
    public void send(MailKind kind, SimpleMailMessage message) {
        take(kind);
        mailSender.send(message);
    }

    /** 확인과 더하기를 한 번에 하나씩. 서버가 한 대라 이것으로 충분 */
    private synchronized void take(MailKind kind) {
        newTransaction.executeWithoutResult(status -> {
            if (isFull(kind)) {
                throw new IllegalStateException("하루 메일 한도에 닿아 보내지 않았습니다: " + kind);
            }
            LocalDateTime now = LocalDateTime.now(clock);
            countRepository.addOne(now.truncatedTo(ChronoUnit.HOURS), now);
            countRepository.deleteBefore(now.minusDays(2));
        });
    }

    private boolean isFull(MailKind kind) {
        // 한 시간 단위로 세므로 24시간에 걸친 칸까지 넉넉히
        long sent = countRepository.sumSentAfter(LocalDateTime.now(clock).minusHours(25));
        boolean full = sent >= (kind.usesReserve() ? dailyLimit : dailyLimit - reserve);
        if (full) {
            log.warn("최근 24시간에 메일 {}통을 보내 {} 메일을 멈춥니다(한도 {}, 예비 {}).", sent, kind, dailyLimit, reserve);
        }
        return full;
    }
}
