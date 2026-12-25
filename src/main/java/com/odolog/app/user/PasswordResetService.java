package com.odolog.app.user;

import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.auth.LoginSessionRegistry;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.user.domain.CommonPasswords;
import com.odolog.app.user.domain.PasswordResetToken;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.PasswordResetConfirmRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.task.TaskExecutionAutoConfiguration;
import org.springframework.core.task.TaskExecutor;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.concurrent.Semaphore;

/** 비밀번호 재설정. 링크 발송(request) → 토큰으로 변경(confirm) */
@Service
@Transactional(readOnly = true)
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);

    /** 링크 유효 시간(분) */
    public static final int VALID_MINUTES = 30;

    /** 같은 주소로의 메일 폭주 방지. 로그인 리미터 공용 */
    private static final String RATE_LIMIT_PREFIX = "password-reset:";

    /**
     * 처리 대기 중인 발급 작업 상한. 넘으면 조용히 버림(응답은 어차피 204)
     * 주소마다 다른 대량 요청이 실행기 대기열을 끝없이 채워 진짜 요청이 수십 초 밀리는 것 방지
     */
    static final int MAX_PENDING = 200;

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final EmailChangeTokenRepository emailChangeTokenRepository;
    private final SocialAccountRepository socialAccountRepository;
    private final PasswordResetMailer mailer;
    private final LoginAttemptLimiter rateLimiter;
    private final LoginSessionRegistry sessionRegistry;
    private final TaskExecutor taskExecutor;
    private final TransactionTemplate transactionTemplate;
    private final Semaphore pending = new Semaphore(MAX_PENDING);
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    // 스프링이 쓸 생성자 지정. 아래 생성자는 테스트의 시계 주입용
    // 실행기는 이름으로. TaskExecutor 타입 빈이 여럿이면 매개변수 이름이 우연히 맞아야 주입됨
    @Autowired
    public PasswordResetService(UserRepository userRepository,
                                PasswordResetTokenRepository tokenRepository,
                                EmailChangeTokenRepository emailChangeTokenRepository,
                                SocialAccountRepository socialAccountRepository,
                                PasswordResetMailer mailer,
                                LoginAttemptLimiter rateLimiter,
                                LoginSessionRegistry sessionRegistry,
                                @Qualifier(TaskExecutionAutoConfiguration.APPLICATION_TASK_EXECUTOR_BEAN_NAME) TaskExecutor taskExecutor,
                                PlatformTransactionManager transactionManager,
                                PasswordEncoder passwordEncoder) {
        this(userRepository, tokenRepository, emailChangeTokenRepository, socialAccountRepository, mailer,
                rateLimiter, sessionRegistry, taskExecutor, transactionManager, passwordEncoder, Clock.systemDefaultZone());
    }

    PasswordResetService(UserRepository userRepository,
                         PasswordResetTokenRepository tokenRepository,
                         EmailChangeTokenRepository emailChangeTokenRepository,
                         SocialAccountRepository socialAccountRepository,
                         PasswordResetMailer mailer,
                         LoginAttemptLimiter rateLimiter,
                         LoginSessionRegistry sessionRegistry,
                         TaskExecutor taskExecutor,
                         PlatformTransactionManager transactionManager,
                         PasswordEncoder passwordEncoder,
                         Clock clock) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.emailChangeTokenRepository = emailChangeTokenRepository;
        this.socialAccountRepository = socialAccountRepository;
        this.mailer = mailer;
        this.rateLimiter = rateLimiter;
        this.sessionRegistry = sessionRegistry;
        this.taskExecutor = taskExecutor;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    /**
     * 재설정 링크 발송. 없는 주소도 같은 정상 응답(가입 여부 노출 방지)
     * 횟수 집계만 요청 스레드에서. 조회·토큰 저장은 다른 스레드라 가입 여부와 무관하게 같은 응답 시간
     * 트랜잭션 없음. 횟수만 세고 나머지는 다른 스레드라 커넥션을 쥘 이유가 없음
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void request(String email, String clientIp) {
        // 로그인과 같은 짝 키. 남의 주소로 열 번 요청해도 그 사람의 재설정 메일은 막히지 않음
        // 계정 전체는 다섯 배. 같은 주소로의 메일 폭주 방지
        String limitKey = RATE_LIMIT_PREFIX + email;
        rateLimiter.acquirePaired(limitKey, clientIp, ErrorCode.TOO_MANY_RESET_REQUESTS, "비밀번호 재설정 요청이 너무 많습니다.");
        mailer.requireCapacity();

        if (!pending.tryAcquire()) {
            log.warn("비밀번호 재설정 대기 작업이 상한({})에 닿아 요청을 버립니다.", MAX_PENDING);
            return;
        }
        try {
            taskExecutor.execute(() -> {
                try {
                    issueWithRetry(email);
                } finally {
                    pending.release();
                }
            });
        } catch (RuntimeException e) {
            // 실행기가 거절하면 작업이 돌지 않으므로 여기서 반납
            pending.release();
            log.error("비밀번호 재설정 작업을 맡기지 못했습니다.", e);
        }
    }

    /**
     * 만료 정리 → 발급. 각각 따로 트랜잭션
     * 동시 요청과 같은 행을 건드려 충돌하면 한 번 다시. 응답은 이미 나가서 실패는 로그로만
     */
    private void issueWithRetry(String email) {
        try {
            // 정리 실패가 발급을 막지 않게 분리
            transactionTemplate.executeWithoutResult(
                    status -> tokenRepository.deleteByExpiresAtBefore(LocalDateTime.now(clock)));
        } catch (RuntimeException e) {
            log.warn("만료된 재설정 토큰 정리 실패. 다음 요청 때 다시 정리됩니다.", e);
        }

        for (int attempt = 1; ; attempt++) {
            try {
                transactionTemplate.executeWithoutResult(status -> issue(email));
                return;
            } catch (ConcurrencyFailureException e) {
                if (attempt >= 2) {
                    log.error("비밀번호 재설정 토큰 발급 실패(동시 요청과 충돌).", e);
                    return;
                }
            } catch (RuntimeException e) {
                log.error("비밀번호 재설정 토큰 발급 실패.", e);
                return;
            }
        }
    }

    /** 토큰 발급 + 커밋 후 메일 예약. 다른 스레드에서 트랜잭션 안에 실행 */
    void issue(String email) {
        // 첫 조회가 잠금. 같은 주소의 동시 요청은 여기서 기다렸다가 앞선 발급의 결과를 보고 진행
        Optional<User> found = userRepository.findLockedByEmail(email);
        if (found.isEmpty()) {
            return;
        }

        User user = found.get();
        // 재발급 시 이전 토큰 폐기
        tokenRepository.deleteByUserId(user.getId());

        String token = LinkToken.generate();
        LocalDateTime expiresAt = LocalDateTime.now(clock).plusMinutes(VALID_MINUTES);
        tokenRepository.save(new PasswordResetToken(user, LinkToken.hash(token), expiresAt));

        try {
            mailer.send(user.getEmail(), token, VALID_MINUTES, user.getLanguage());
        } catch (RuntimeException e) {
            // 토큰은 저장. 메일만 실패
            log.error("비밀번호 재설정 메일 예약 실패.", e);
        }
    }

    /**
     * 토큰으로 비밀번호 변경. 성공 시 토큰 즉시 만료
     * 잠금은 발급과 같은 순서(사용자 → 토큰). 반대 순서면 같은 주소의 발급과 겹칠 때 데드락
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void confirm(PasswordResetConfirmRequest request) {
        String tokenHash = LinkToken.hash(request.token());

        // 주인 확인은 잠금 없이 따로. 잠그는 트랜잭션의 첫 조회가 사용자 행 잠금이 되게
        // 쓸 수 없는 토큰은 BCrypt 전에 거절
        Long userId = tokenRepository.findUsableOwnerId(tokenHash, LocalDateTime.now(clock))
                .orElseThrow(PasswordResetService::invalidLink);

        // 링크는 쓰이지 않은 채 남아 다른 비밀번호로 다시 시도 가능
        CommonPasswords.reject(request.newPassword(), "newPassword");

        // 새 해시는 잠그기 전에. BCrypt 동안 사용자 행 잠금을 쥐지 않게
        String newHash = passwordEncoder.encode(request.newPassword());
        transactionTemplate.executeWithoutResult(status -> confirmLocked(userId, tokenHash, newHash));
    }

    private void confirmLocked(Long userId, String tokenHash, String newHash) {
        LocalDateTime now = LocalDateTime.now(clock);

        User user = userRepository.findLockedById(userId).orElseThrow(PasswordResetService::invalidLink);
        // 기다리는 사이 재발급·사용으로 바뀌었으면 여기서 걸림
        PasswordResetToken token = tokenRepository.findByTokenHash(tokenHash)
                .filter(candidate -> candidate.isUsable(now))
                .orElseThrow(PasswordResetService::invalidLink);

        user.changePassword(newHash);
        token.markUsed(now);
        // 진행 중인 주소 변경 취소. 변경 요청 알림 메일이 권하는 탈출구
        emailChangeTokenRepository.deleteByUserId(userId);
        // 카카오 연결도 끊음. 주인은 이메일이 같으면 다음 카카오 로그인 때 저절로 다시 연결됨
        socialAccountRepository.deleteByUserId(userId);

        // 잠금 해제·세션 종료는 커밋 뒤. 세션 표는 별도 트랜잭션이라 안에서 지우면 롤백돼도 사라짐
        String loginKey = UserService.LOGIN_KEY_PREFIX + user.getEmail();
        String passwordCheckKey = UserService.PASSWORD_CHECK_KEY_PREFIX + userId;
        afterCommit(() -> {
            // 어느 IP 에서 잠겼든 풂(계정 키와 짝 키 전부)
            rateLimiter.forgetWithPairs(loginKey);
            // 비밀번호 확인 잠금도 해제. 남기면 재설정 직후 변경·탈퇴가 10분간 막힘
            rateLimiter.recordSuccess(passwordCheckKey);
            sessionRegistry.invalidateAll(userId);
        });
    }

    private static AuthenticationFailedException invalidLink() {
        return new AuthenticationFailedException(ErrorCode.RESET_LINK_INVALID,
                "링크가 만료되었거나 이미 사용되었습니다. 다시 요청해 주세요.");
    }

    /** 트랜잭션 밖(단위 테스트)이면 바로 실행 */
    private static void afterCommit(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }
}
