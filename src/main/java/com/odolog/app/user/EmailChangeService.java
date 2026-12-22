package com.odolog.app.user;

import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.user.domain.EmailChangeToken;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.EmailChangeRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.task.TaskExecutionAutoConfiguration;
import org.springframework.core.task.TaskExecutor;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.concurrent.Semaphore;

/**
 * 이메일 주소 변경. 현재 비밀번호 확인 → 새 주소로 링크(request) → 링크를 열면 바뀜(confirm)
 * 새 주소를 링크로 확인하는 이유는 오타나 남의 주소로 계정이 넘어가 재설정 메일을 영영 못 받는 것 방지
 */
@Service
@Transactional(readOnly = true)
public class EmailChangeService {

    private static final Logger log = LoggerFactory.getLogger(EmailChangeService.class);

    /** 링크 유효 시간(시간). 가입 링크와 같음 */
    public static final int VALID_HOURS = 24;

    /** 한 계정이 보내는 메일 폭주 방지. 세션 사용자 id 기준 */
    static final String RATE_LIMIT_PREFIX = "email-change:";
    static final String DAILY_LIMIT_PREFIX = "email-change-day:";
    static final int DAILY_REQUESTS = 10;

    /** 처리 대기 중인 발급 작업 상한. 넘으면 조용히 버림(응답은 어차피 204) */
    static final int MAX_PENDING = 200;

    private final UserService userService;
    private final UserRepository userRepository;
    private final EmailChangeTokenRepository tokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final EmailChangeMailer mailer;
    private final LoginAttemptLimiter rateLimiter;
    private final TaskExecutor taskExecutor;
    private final TransactionTemplate transactionTemplate;
    private final Semaphore pending = new Semaphore(MAX_PENDING);
    private final Clock clock;

    // 스프링이 쓸 생성자 지정. 아래 생성자는 테스트의 시계 주입용
    @Autowired
    public EmailChangeService(UserService userService,
                              UserRepository userRepository,
                              EmailChangeTokenRepository tokenRepository,
                              PasswordResetTokenRepository passwordResetTokenRepository,
                              EmailChangeMailer mailer,
                              LoginAttemptLimiter rateLimiter,
                              @Qualifier(TaskExecutionAutoConfiguration.APPLICATION_TASK_EXECUTOR_BEAN_NAME) TaskExecutor taskExecutor,
                              PlatformTransactionManager transactionManager) {
        this(userService, userRepository, tokenRepository, passwordResetTokenRepository, mailer, rateLimiter,
                taskExecutor, transactionManager, Clock.systemDefaultZone());
    }

    EmailChangeService(UserService userService,
                       UserRepository userRepository,
                       EmailChangeTokenRepository tokenRepository,
                       PasswordResetTokenRepository passwordResetTokenRepository,
                       EmailChangeMailer mailer,
                       LoginAttemptLimiter rateLimiter,
                       TaskExecutor taskExecutor,
                       PlatformTransactionManager transactionManager,
                       Clock clock) {
        this.userService = userService;
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.mailer = mailer;
        this.rateLimiter = rateLimiter;
        this.taskExecutor = taskExecutor;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.clock = clock;
    }

    /**
     * 확인 링크 발송. 새 주소가 이미 가입돼 있어도 같은 204(가입 여부 노출 방지), 그 주소엔 안내 메일
     * 비밀번호 확인(BCrypt)까지만 요청 스레드에서. 조회·저장·메일은 다른 스레드라 가입 여부와 무관하게 같은 응답 시간
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void request(Long userId, EmailChangeRequest request) {
        rateLimiter.acquire(RATE_LIMIT_PREFIX + userId,
                ErrorCode.TOO_MANY_EMAIL_CHANGE_REQUESTS, "이메일 변경 요청이 너무 많습니다.");

        // 같은 주소인지는 DB 가 판단(대소문자·전각을 같게 봄). 자기 주소라 알려도 됨
        boolean same = userRepository.findByEmail(request.newEmail())
                .map(owner -> owner.getId().equals(userId))
                .orElse(false);
        if (same) {
            throw new InvalidRequestException(ErrorCode.SAME_EMAIL, "지금 쓰는 이메일 주소와 같습니다.", "newEmail");
        }

        String verifiedHash = userService.verifyPassword(userId, request.currentPassword());
        // 한 번에 두 통(새 주소·옛 주소)이고 예비분까지 쓰는 메일이라 계정마다 하루 횟수도
        rateLimiter.acquireDaily(DAILY_LIMIT_PREFIX + userId, DAILY_REQUESTS,
                ErrorCode.MAIL_REQUEST_DAILY_LIMIT, "이메일 변경 요청이 너무 많습니다.");
        mailer.requireCapacity();

        if (!pending.tryAcquire()) {
            log.warn("주소 변경 메일 대기 작업이 상한({})에 닿아 요청을 버립니다.", MAX_PENDING);
            return;
        }
        try {
            taskExecutor.execute(() -> {
                try {
                    issueWithRetry(userId, verifiedHash, request.newEmail());
                } finally {
                    pending.release();
                }
            });
        } catch (RuntimeException e) {
            // 실행기가 거절하면 작업이 돌지 않으므로 여기서 반납
            pending.release();
            log.error("주소 변경 메일 작업을 맡기지 못했습니다.", e);
        }
    }

    /** 만료 정리 → 발급. 각각 따로 트랜잭션. 동시 요청과 충돌하면 한 번 다시 */
    private void issueWithRetry(Long userId, String verifiedHash, String newEmail) {
        try {
            transactionTemplate.executeWithoutResult(
                    status -> tokenRepository.deleteByExpiresAtBefore(LocalDateTime.now(clock)));
        } catch (RuntimeException e) {
            log.warn("만료된 주소 변경 토큰 정리 실패. 다음 요청 때 다시 정리됩니다.", e);
        }

        for (int attempt = 1; ; attempt++) {
            try {
                transactionTemplate.executeWithoutResult(status -> issue(userId, verifiedHash, newEmail));
                return;
            } catch (ConcurrencyFailureException e) {
                if (attempt >= 2) {
                    log.error("주소 변경 토큰 발급 실패(동시 요청과 충돌).", e);
                    return;
                }
            } catch (RuntimeException e) {
                log.error("주소 변경 토큰 발급 실패.", e);
                return;
            }
        }
    }

    /** 토큰 발급 + 커밋 후 메일 예약. 다른 스레드에서 트랜잭션 안에 실행 */
    void issue(Long userId, String verifiedHash, String newEmail) {
        // 첫 조회가 사용자 행 잠금. 확인 뒤 탈퇴·비밀번호 변경이 끝났으면 보내지 않음
        Optional<User> found = userRepository.findLockedById(userId)
                .filter(user -> user.getPassword().equals(verifiedHash));
        if (found.isEmpty()) {
            return;
        }
        User user = found.get();

        Optional<User> owner = userRepository.findByEmail(newEmail);
        if (owner.isPresent()) {
            if (!owner.get().getId().equals(userId)) {
                // 받는 사람은 그 계정의 주인이라 그 계정의 언어로
                mailer.sendAddressInUse(owner.get().getEmail(), owner.get().getLanguage());
                mailer.sendRequested(user.getEmail(), newEmail, user.getLanguage());
            }
            return;
        }

        // 재발급 시 이전 링크 폐기
        tokenRepository.deleteByUserId(userId);

        String token = LinkToken.generate();
        LocalDateTime expiresAt = LocalDateTime.now(clock).plusHours(VALID_HOURS);
        tokenRepository.save(new EmailChangeToken(user, newEmail, LinkToken.hash(token), expiresAt));

        mailer.sendVerification(newEmail, token, VALID_HOURS, user.getLanguage());
        mailer.sendRequested(user.getEmail(), newEmail, user.getLanguage());
    }

    /**
     * 링크의 토큰으로 주소 변경. 바뀐 사용자의 id 를 돌려줌(세션 끊기는 컨트롤러가 커밋 뒤)
     * 로그인을 요구하지 않음. 링크는 다른 기기의 메일 앱에서 열리기 쉽고, 요청 때 비밀번호를 이미 확인함
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Long confirm(String rawToken) {
        String tokenHash = LinkToken.hash(rawToken);

        // 주인 확인은 잠금 없이 따로. 잠그는 트랜잭션의 첫 조회가 사용자 행 잠금이 되게
        Long userId = tokenRepository.findUsableOwnerId(tokenHash, LocalDateTime.now(clock))
                .orElseThrow(EmailChangeService::invalidLink);

        transactionTemplate.executeWithoutResult(status -> confirmLocked(userId, tokenHash));
        return userId;
    }

    private void confirmLocked(Long userId, String tokenHash) {
        // 잠금 순서는 사용자 → 토큰. 발급과 같은 순서라 데드락 없음
        User user = userRepository.findLockedById(userId).orElseThrow(EmailChangeService::invalidLink);
        // 기다리는 사이 재발급·사용·비밀번호 변경으로 지워졌으면 여기서 걸림
        EmailChangeToken token = tokenRepository.findByTokenHash(tokenHash)
                .filter(candidate -> candidate.isUsable(LocalDateTime.now(clock)))
                .orElseThrow(EmailChangeService::invalidLink);

        String oldEmail = user.getEmail();
        String newEmail = token.getNewEmail();

        // 링크를 받은 사이 그 주소로 가입·변경을 마친 계정. 링크를 연 사람이 주소 주인이라 알려도 됨
        boolean takenByOther = userRepository.findByEmail(newEmail)
                .map(owner -> !owner.getId().equals(userId))
                .orElse(false);
        if (takenByOther) {
            throw new ConflictException(ErrorCode.EMAIL_DUPLICATE, "이미 가입된 이메일입니다.");
        }

        user.changeEmail(newEmail);
        tokenRepository.deleteByUserId(userId);
        // 옛 주소로 보낸 재설정 링크 폐기. 옛 메일함을 가진 사람이 바뀐 계정의 비밀번호를 정하지 못하게
        passwordResetTokenRepository.deleteByUserId(userId);

        mailer.sendChanged(oldEmail, newEmail, user.getLanguage());
    }

    private static AuthenticationFailedException invalidLink() {
        return new AuthenticationFailedException(ErrorCode.EMAIL_CHANGE_LINK_INVALID,
                "링크가 만료되었거나 이미 사용되었습니다. 다시 요청해 주세요.");
    }
}
