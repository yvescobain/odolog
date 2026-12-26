package com.odolog.app.user;

import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.validation.InputText;
import com.odolog.app.user.domain.CommonPasswords;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.SignUpToken;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.SignUpRequest;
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
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.concurrent.Semaphore;

/**
 * 회원가입. 주소 확인 링크 발송(request) → 링크에서 비밀번호를 정해 계정 생성(complete)
 * 비밀번호를 링크 뒤에 받는 이유는 남이 내 주소로 자기 비밀번호를 걸어 둔 링크를 보내지 못하게
 */
@Service
@Transactional(readOnly = true)
public class SignUpService {

    private static final Logger log = LoggerFactory.getLogger(SignUpService.class);

    /** 링크 유효 시간(시간) */
    public static final int VALID_HOURS = 24;

    /** 같은 주소로의 메일 폭주 방지. IP 키(signup-ip:)는 컨트롤러가 셈 */
    static final String RATE_LIMIT_PREFIX = "signup:";

    /** 처리 대기 중인 발급 작업 상한. 넘으면 조용히 버림(응답은 어차피 204) */
    static final int MAX_PENDING = 200;

    private final UserRepository userRepository;
    private final SignUpTokenRepository tokenRepository;
    private final SignUpMailer mailer;
    private final LoginAttemptLimiter rateLimiter;
    private final TaskExecutor taskExecutor;
    private final TransactionTemplate transactionTemplate;
    private final Semaphore pending = new Semaphore(MAX_PENDING);
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    // 스프링이 쓸 생성자 지정. 아래 생성자는 테스트의 시계 주입용
    @Autowired
    public SignUpService(UserRepository userRepository,
                         SignUpTokenRepository tokenRepository,
                         SignUpMailer mailer,
                         LoginAttemptLimiter rateLimiter,
                         @Qualifier(TaskExecutionAutoConfiguration.APPLICATION_TASK_EXECUTOR_BEAN_NAME) TaskExecutor taskExecutor,
                         PlatformTransactionManager transactionManager,
                         PasswordEncoder passwordEncoder) {
        this(userRepository, tokenRepository, mailer, rateLimiter, taskExecutor, transactionManager,
                passwordEncoder, Clock.systemDefaultZone());
    }

    SignUpService(UserRepository userRepository,
                  SignUpTokenRepository tokenRepository,
                  SignUpMailer mailer,
                  LoginAttemptLimiter rateLimiter,
                  TaskExecutor taskExecutor,
                  PlatformTransactionManager transactionManager,
                  PasswordEncoder passwordEncoder,
                  Clock clock) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.mailer = mailer;
        this.rateLimiter = rateLimiter;
        this.taskExecutor = taskExecutor;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    /**
     * 확인 링크 발송. 이미 가입된 주소도 같은 응답(가입 여부 노출 방지), 그 주소엔 안내 메일
     * 요청 스레드는 횟수만 셈. 조회·저장·메일은 다른 스레드라 가입 여부와 무관하게 같은 응답 시간
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void request(String email, Language language, String clientIp) {
        // 재설정과 같은 짝 키. 남의 주소로 열 번 요청해도 그 사람의 가입 메일은 막히지 않음
        rateLimiter.acquirePaired(RATE_LIMIT_PREFIX + email, clientIp,
                ErrorCode.TOO_MANY_SIGNUP_ATTEMPTS, "회원가입 요청이 너무 많습니다.");
        mailer.requireCapacity();
        Language mailLanguage = language == null ? Language.KO : language;

        if (!pending.tryAcquire()) {
            log.warn("가입 메일 대기 작업이 상한({})에 닿아 요청을 버립니다.", MAX_PENDING);
            return;
        }
        try {
            taskExecutor.execute(() -> {
                try {
                    issueWithRetry(email, mailLanguage);
                } finally {
                    pending.release();
                }
            });
        } catch (RuntimeException e) {
            // 실행기가 거절하면 작업이 돌지 않으므로 여기서 반납
            pending.release();
            log.error("가입 메일 작업을 맡기지 못했습니다.", e);
        }
    }

    /** 만료 정리 → 발급. 각각 따로 트랜잭션. 동시 요청과 충돌하면 한 번 다시 */
    private void issueWithRetry(String email, Language language) {
        try {
            transactionTemplate.executeWithoutResult(
                    status -> tokenRepository.deleteByExpiresAtBefore(LocalDateTime.now(clock)));
        } catch (RuntimeException e) {
            log.warn("만료된 가입 토큰 정리 실패. 다음 요청 때 다시 정리됩니다.", e);
        }

        for (int attempt = 1; ; attempt++) {
            try {
                transactionTemplate.executeWithoutResult(status -> issue(email, language));
                return;
            } catch (ConcurrencyFailureException e) {
                if (attempt >= 2) {
                    log.error("가입 토큰 발급 실패(동시 요청과 충돌).", e);
                    return;
                }
            } catch (RuntimeException e) {
                log.error("가입 토큰 발급 실패.", e);
                return;
            }
        }
    }

    /** 토큰 발급 + 커밋 후 메일 예약. 다른 스레드에서 트랜잭션 안에 실행 */
    void issue(String email, Language language) {
        Optional<User> existing = userRepository.findByEmail(email);
        if (existing.isPresent()) {
            // 받는 사람은 계정 주인이라 그 계정의 언어로
            mailer.sendAlreadyRegistered(existing.get().getEmail(), existing.get().getLanguage());
            return;
        }

        // 재발급 시 이전 링크 폐기
        tokenRepository.deleteByEmail(email);

        String token = LinkToken.generate();
        LocalDateTime expiresAt = LocalDateTime.now(clock).plusHours(VALID_HOURS);
        tokenRepository.save(new SignUpToken(email, LinkToken.hash(token), expiresAt));

        mailer.sendVerification(email, token, VALID_HOURS, language);
    }

    /**
     * 링크의 토큰으로 계정 생성. 성공 시 그 주소의 링크 전부 폐기
     * 입력 검증과 BCrypt 는 트랜잭션 밖에서 먼저. 쓸 수 없는 링크는 BCrypt 전에 거절
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public User complete(SignUpRequest request) {
        String tokenHash = LinkToken.hash(request.token());
        String email = tokenRepository.findUsableEmail(tokenHash, LocalDateTime.now(clock))
                .orElseThrow(SignUpService::invalidLink);
        CommonPasswords.reject(request.password(), "password");

        // 비밀번호는 아래에서. 닉네임·설정 검증(400)이 BCrypt 보다 먼저
        User user = new User(email, "", InputText.required(request.nickname(), "nickname"));
        UserService.applyInitialSettings(user, request.language(), request.timeZone(), request.currency(), request.unitSystem());
        UserService.applyCompanion(user, request.companionShape(), request.companionColor());
        user.changePassword(passwordEncoder.encode(request.password()));

        return transactionTemplate.execute(status -> completeLocked(tokenHash, user));
    }

    private User completeLocked(String tokenHash, User user) {
        // 같은 링크를 두 번 눌렀으면 늦은 쪽은 기다렸다가 지워진 토큰을 봄
        SignUpToken token = tokenRepository.findByTokenHash(tokenHash)
                .filter(candidate -> candidate.isUsable(LocalDateTime.now(clock)))
                .orElseThrow(SignUpService::invalidLink);

        // 링크를 받은 뒤 다른 링크로 먼저 가입을 마친 경우. 링크를 연 사람이 주소 주인이라 알려도 됨
        if (userRepository.existsByEmail(token.getEmail())) {
            throw new ConflictException(ErrorCode.EMAIL_DUPLICATE, "이미 가입된 이메일입니다.");
        }

        tokenRepository.deleteByEmail(token.getEmail());
        return userRepository.save(user);
    }

    private static AuthenticationFailedException invalidLink() {
        return new AuthenticationFailedException(ErrorCode.SIGNUP_LINK_INVALID,
                "가입 링크가 만료되었거나 이미 사용되었습니다. 다시 가입해 주세요.");
    }
}
