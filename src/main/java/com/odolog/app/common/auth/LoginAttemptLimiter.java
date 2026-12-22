package com.odolog.app.common.auth;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 시도 횟수 제한. 인메모리라 재시작 시 초기화
 * 키는 용도 접두사를 붙여 구분. 로그인·재설정 요청은 이메일+IP 짝·계정 전체·IP, 가입은 IP, 비밀번호 확인은 사용자 id
 * 잠금 문구는 호출하는 쪽이 전달
 * 없는 계정도 집계. 계정 존재 여부 노출 방지
 */
@Component
public class LoginAttemptLimiter {

    /** 창 안에서 허용하는 시도 횟수 기본값. E2E 처럼 한 곳에서 계정을 많이 만드는 환경만 설정으로 늘림 */
    static final int DEFAULT_MAX_ATTEMPTS = 10;
    /** 집계 창. 창의 첫 시도부터 계산. 마지막 시도 기준이면 창보다 짧은 간격의 정상 시도가 끝없이 누적 */
    private static final Duration WINDOW = Duration.ofMinutes(10);
    /** 잠금 유지 시간 */
    private static final Duration LOCK = Duration.ofMinutes(10);
    /** 하루 한도의 창. 넘으면 창이 끝날 때까지 잠금 */
    private static final Duration DAY = Duration.ofDays(1);
    /** 만료 항목 정리 기준 크기 */
    private static final int PURGE_THRESHOLD = 10_000;
    /**
     * 맵 크기 상한. 10분 안에 서로 다른 키가 쏟아지면 만료 정리로는 못 줄임
     * 넘으면 잠기지 않은 키 중 가장 오래 쉰 것부터 상한의 90% 까지 버림
     * 지금 대입당하는 키는 마지막 시도가 최근이라 남음. 시도 횟수로 고르면 키마다 두 번 보내 피해 감
     */
    static final int HARD_LIMIT = 100_000;
    /** 정리 최소 간격. 기준을 넘긴 뒤 매 요청 전체 순회 방지 */
    private static final Duration PURGE_INTERVAL = Duration.ofMinutes(1);

    private final Map<String, Attempt> attempts = new ConcurrentHashMap<>();
    private final Clock clock;
    private final int maxAttempts;

    /** 공유 키의 한도 배수. 같은 공유기 뒤의 가족·사무실이 함께 걸리지 않을 만큼. 계정 전체 키도 같은 배수 */
    static final int SHARED_FACTOR = 5;

    /**
     * 짝 키 구분자. 공백은 이메일(EMAIL_CHARS)에 들어올 수 없는 글자
     * 이메일에 올 수 있는 글자면 "주소|IP" 를 이메일로 보내 남의 짝 키를 올릴 수 있음
     */
    private static final String PAIR = " ";
    private volatile Instant lastPurge = Instant.EPOCH;

    @Autowired
    public LoginAttemptLimiter(@Value("${odolog.rate-limit.max-attempts:10}") int maxAttempts) {
        this(Clock.systemUTC(), maxAttempts);
    }

    LoginAttemptLimiter(Clock clock) {
        this(clock, DEFAULT_MAX_ATTEMPTS);
    }

    LoginAttemptLimiter(Clock clock, int maxAttempts) {
        this.clock = clock;
        this.maxAttempts = maxAttempts;
    }

    /**
     * 시도 한 번 집계 후 한도를 넘었으면 429. 검증보다 먼저 호출
     * 성공 뒤 처리는 부르는 쪽이 키마다 고름. 통째로 지우는 recordSuccess 또는 그 한 번만 되돌리는 refund
     * 확인과 집계가 한 번의 compute. 동시 요청이 함께 확인을 통과하는 것 방지
     * reason 은 완성된 문장. 조사 자동 결합 시 받침 오류 방지. 화면 문구는 code 로
     */
    public void acquire(String key, ErrorCode code, String reason) {
        acquire(key, maxAttempts, WINDOW, code, reason);
    }

    /** 여러 사람이 함께 쓰는 키(IP). 한 사람 기준 한도의 SHARED_FACTOR 배 */
    public void acquireShared(String key, ErrorCode code, String reason) {
        acquire(key, maxAttempts * SHARED_FACTOR, WINDOW, code, reason);
    }

    /**
     * 첫 시도부터 하루 창에 limit 번. 넘으면 그 창이 끝날 때까지 잠금
     * 10분 한도만으로는 하루 1,400번이 가능한 메일 발송용. 한도는 부르는 쪽이 정하고 E2E 설정의 영향을 받지 않음
     */
    public void acquireDaily(String key, int limit, ErrorCode code, String reason) {
        acquire(key, limit, DAY, code, reason);
    }

    /** interval 에 한 번. 두 번째는 첫 번째부터 interval 이 지날 때까지 거절. 0 이면 세지 않음(E2E) */
    public void acquireOnce(String key, Duration interval, ErrorCode code, String reason) {
        if (!interval.isZero()) {
            acquire(key, 1, interval, code, reason);
        }
    }

    /**
     * 짝 키(계정 IP, 구분자는 공백) 한도 → 계정 전체 한도(SHARED_FACTOR 배) 순서로 집계. 로그인·재설정 요청 공용
     * 계정 쪽이 잠겨 거절되면 짝 키의 이번 시도는 되돌림. 안 그러면 남이 잠근 동안 다시 누른 횟수로 자기 짝까지 잠김
     */
    public void acquirePaired(String accountKey, String clientIp, ErrorCode code, String reason) {
        String pairKey = pair(accountKey, clientIp);
        acquire(pairKey, code, reason);
        try {
            acquireShared(accountKey, code, reason);
        } catch (TooManyRequestsException e) {
            refund(pairKey);
            throw e;
        }
    }

    private void acquire(String key, int limit, Duration window, ErrorCode code, String reason) {
        Instant now = clock.instant();
        Instant[] lockedUntil = new Instant[1];

        attempts.compute(key(key), (ignored, current) -> {
            Attempt attempt = current == null ? new Attempt() : current;

            if (attempt.lockedUntil != null && now.isBefore(attempt.lockedUntil)) {
                lockedUntil[0] = attempt.lockedUntil;
                return attempt;
            }

            // 창이 끝났거나 잠금이 끝났으면 지금부터 새 창
            if (attempt.windowStart == null || attempt.lockedUntil != null
                    || Duration.between(attempt.windowStart, now).compareTo(window) > 0) {
                attempt.attempts = 0;
                attempt.lockedUntil = null;
                attempt.windowStart = now;
            }

            attempt.window = window;
            attempt.attempts += 1;
            attempt.lastAttempt = now;

            if (attempt.attempts > limit) {
                // 10분 창은 넘은 때부터 10분, 나머지(하루·재발송 간격)는 창이 끝날 때까지
                attempt.lockedUntil = window.equals(WINDOW) ? now.plus(LOCK) : attempt.windowStart.plus(window);
                lockedUntil[0] = attempt.lockedUntil;
            }

            return attempt;
        });

        purgeIfCrowded(now);

        if (lockedUntil[0] != null) {
            // 남은 시간을 분 단위로 올림. 막 잠긴 직후는 정확히 10분
            long remainingMillis = Duration.between(now, lockedUntil[0]).toMillis();
            long minutes = Math.max(1, (remainingMillis + 59_999) / 60_000);
            throw new TooManyRequestsException(code, reason + " " + minutes + "분 후 다시 시도해 주세요.", minutes);
        }
    }

    /**
     * 통과한 시도 하나만 되돌림. 여럿이 쓰는 키(IP)에서 성공한 로그인, 계정 쪽에서 거절된 짝 키의 시도
     * 기록을 통째로 지우면 계정 하나로 성공을 끼워 넣어 실패 집계를 계속 비울 수 있음. 잠금은 유지
     */
    public void refund(String key) {
        attempts.computeIfPresent(key(key), (ignored, attempt) -> {
            if (attempt.lockedUntil == null && attempt.attempts > 0) {
                attempt.attempts -= 1;
            }
            return attempt;
        });
    }

    /** 성공 시 기록 삭제. 옛 실패로 인한 잠금 방지 */
    public void recordSuccess(String key) {
        attempts.remove(key(key));
    }

    /**
     * 그 키와 그 키에 IP 를 붙인 짝 키(key ip) 전부 삭제. 재설정을 마친 계정의 잠금을 어느 IP 에서든 풂
     * 같은 접두사의 다른 키(a@b.com 과 a@b.com.x)는 남김
     */
    public void forgetWithPairs(String key) {
        String normalized = key(key);
        attempts.keySet().removeIf(candidate -> candidate.equals(normalized) || candidate.startsWith(normalized + PAIR));
    }

    /** 계정 키와 IP 를 묶은 짝 키. 한 곳의 시도가 남의 계정 전체를 잠그지 못하게 짝 단위로 셈 */
    public static String pair(String accountKey, String clientIp) {
        return accountKey + PAIR + clientIp;
    }

    /**
     * 키 정규화(공백·대소문자)
     * 이메일은 출력 가능한 ASCII 만 받으므로 DB(unicode_ci) 비교와 같은 기준
     */
    private String key(String rawKey) {
        return rawKey == null ? "" : rawKey.trim().toLowerCase(Locale.ROOT);
    }

    /** 임의 이메일 대량 입력 시 맵 무한 증가 방지 */
    private void purgeIfCrowded(Instant now) {
        if (attempts.size() > HARD_LIMIT) {
            evictIdlest(now);
        }
        if (attempts.size() < PURGE_THRESHOLD || now.isBefore(lastPurge.plus(PURGE_INTERVAL))) {
            return;
        }
        lastPurge = now;

        attempts.values().removeIf(attempt ->
                (attempt.lockedUntil == null || now.isAfter(attempt.lockedUntil))
                        && attempt.lastAttempt != null
                        && Duration.between(attempt.lastAttempt, now).compareTo(attempt.window) > 0);
    }

    /** 한 번에 한 스레드만. 여럿이 동시에 정렬하면 그 자체가 부하 */
    private synchronized void evictIdlest(Instant now) {
        int excess = attempts.size() - HARD_LIMIT * 9 / 10;
        if (excess <= 0) {
            return;
        }
        // 시각을 먼저 복사해 정렬. 정렬 중에 다른 요청이 값을 바꾸면 비교 규칙이 깨져 예외(500)
        record Candidate(String key, Attempt attempt, Instant lastAttempt) {
        }
        attempts.entrySet().stream()
                .map(entry -> {
                    Attempt attempt = entry.getValue();
                    Instant last = attempt.lastAttempt;
                    Instant locked = attempt.lockedUntil;
                    boolean evictable = last != null && (locked == null || now.isAfter(locked));
                    return evictable ? new Candidate(entry.getKey(), attempt, last) : null;
                })
                .filter(Objects::nonNull)
                .sorted(Comparator.comparing(Candidate::lastAttempt))
                .limit(excess)
                .forEach(candidate -> attempts.remove(candidate.key(), candidate.attempt()));
    }

    private static final class Attempt {
        private int attempts;
        private Instant windowStart;
        private Instant lastAttempt;
        private Instant lockedUntil;
        /** 이 키의 창. 정리할 때 하루 창의 기록을 10분 쉬었다고 지우지 않게 */
        private Duration window = WINDOW;
    }
}
