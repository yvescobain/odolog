package com.odolog.app.user;

import com.odolog.app.user.KakaoClient.KakaoProfile;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * 앱에 건네는 한 번짜리 교환권. 로그인 창과 앱은 쿠키를 나누지 않아 카카오의 답을 주소로 넘겨야 함
 * 주소에는 교환권만 싣고 누구인지는 서버에 둠. 메모리라 재시작하면 잊음, 다시 누르면 됨
 */
@Component
public class KakaoAppTickets {

    static final Duration VALID = Duration.ofMinutes(2);
    static final int MAX_TICKETS = 10_000;

    private record Entry(String challenge, KakaoProfile profile, long expiresAt) {
    }

    // 넣은 순서 = 만료 순서. 앞에서부터 치움
    private final Map<String, Entry> tickets = new LinkedHashMap<>();
    private final Clock clock;

    public KakaoAppTickets() {
        this(Clock.systemUTC());
    }

    KakaoAppTickets(Clock clock) {
        this.clock = clock;
    }

    /** challenge 는 앱만 아는 값의 SHA-256. 교환권이 다른 앱으로 새도 그 값 없이는 못 씀 */
    synchronized String issue(String challenge, KakaoProfile profile) {
        long now = clock.millis();
        Iterator<Entry> oldest = tickets.values().iterator();
        while (oldest.hasNext() && (oldest.next().expiresAt() <= now || tickets.size() >= MAX_TICKETS)) {
            oldest.remove();
        }
        String ticket = LinkToken.generate();
        tickets.put(LinkToken.hash(ticket), new Entry(challenge, profile, now + VALID.toMillis()));
        return ticket;
    }

    /** 맞지 않는 값으로 내도 교환권은 사라짐 */
    synchronized Optional<KakaoProfile> redeem(String ticket, String verifier) {
        Entry entry = tickets.remove(LinkToken.hash(ticket));
        if (entry == null || entry.expiresAt() <= clock.millis()
                || !entry.challenge().equals(LinkToken.hash(verifier))) {
            return Optional.empty();
        }
        return Optional.of(entry.profile());
    }
}
