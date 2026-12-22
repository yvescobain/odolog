package com.odolog.app.common.auth;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * 로그인 없이 메일을 부르는 요청(가입 링크·비밀번호 재설정)의 간격과 하루 횟수
 * 10분 한도(LoginAttemptLimiter)만으로는 한 IP 에서 하루 1,400번이 가능해 메일 한도가 바닥남
 */
@Component
public class MailRequestLimiter {

    /** 가입과 재설정을 합쳐 셈. 나누면 두 배가 됨 */
    private static final String IP_DAY_KEY_PREFIX = "mail-ip-day:";
    private static final String WAIT_KEY_PREFIX = "mail-wait:";

    private final LoginAttemptLimiter limiter;
    private final Duration resendWait;
    private final int dailyPerIp;

    public MailRequestLimiter(LoginAttemptLimiter limiter,
                              @Value("${odolog.rate-limit.resend-wait-seconds:60}") int resendWaitSeconds,
                              @Value("${odolog.rate-limit.mail-requests-per-ip-daily:30}") int dailyPerIp) {
        this.limiter = limiter;
        this.resendWait = Duration.ofSeconds(resendWaitSeconds);
        this.dailyPerIp = dailyPerIp;
    }

    /** 통과하지 못하면 429. 가입된 주소인지와 무관하게 같은 기준 */
    public void acquire(String purpose, String email, String clientIp) {
        limiter.acquireDaily(IP_DAY_KEY_PREFIX + clientIp, dailyPerIp,
                ErrorCode.MAIL_REQUEST_DAILY_LIMIT, "메일 요청이 너무 많습니다.");
        try {
            limiter.acquireOnce(WAIT_KEY_PREFIX + purpose + ":" + email, resendWait,
                    ErrorCode.MAIL_RESEND_WAIT, "방금 메일을 요청했습니다.");
        } catch (TooManyRequestsException e) {
            // 메일이 나가지 않은 요청은 하루 횟수에서 뺌. 급해서 여러 번 누른 사람이 하루를 잃지 않게
            refund(clientIp);
            throw e;
        }
    }

    /** 뒤의 검사에서 거절돼 메일이 나가지 않은 요청 */
    public void refund(String clientIp) {
        limiter.refund(IP_DAY_KEY_PREFIX + clientIp);
    }
}
