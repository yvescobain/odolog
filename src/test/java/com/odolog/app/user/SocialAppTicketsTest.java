package com.odolog.app.user;

import com.odolog.app.user.domain.SocialProvider;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SocialAppTicketsTest {

    private static final SocialProfile PROFILE = new SocialProfile(SocialProvider.KAKAO, "1", "a@odolog.com");
    private static final String CHALLENGE = LinkToken.hash("verifier");

    private final Clock clock = mock(Clock.class);
    private final SocialAppTickets tickets = new SocialAppTickets(clock);

    @Test
    @DisplayName("한 번만 쓸 수 있고, 앱만 아는 값이 다르면 못 쓰며 그 교환권도 사라진다")
    void once() {
        String ticket = tickets.issue(CHALLENGE, PROFILE);
        assertThat(tickets.redeem(ticket, "verifier")).contains(PROFILE);
        assertThat(tickets.redeem(ticket, "verifier")).isEmpty();

        String stolen = tickets.issue(CHALLENGE, PROFILE);
        assertThat(tickets.redeem(stolen, "guess")).isEmpty();
        assertThat(tickets.redeem(stolen, "verifier")).isEmpty();
    }

    @Test
    @DisplayName("2분이 지나면 못 쓴다")
    void expires() {
        String ticket = tickets.issue(CHALLENGE, PROFILE);
        String other = tickets.issue(CHALLENGE, PROFILE);

        when(clock.millis()).thenReturn(SocialAppTickets.VALID.toMillis() - 1);
        assertThat(tickets.redeem(other, "verifier")).isPresent();
        when(clock.millis()).thenReturn(SocialAppTickets.VALID.toMillis());
        assertThat(tickets.redeem(ticket, "verifier")).isEmpty();
    }

    @Test
    @DisplayName("가득 차면 오래된 것부터 버린다")
    void capacity() {
        SocialAppTickets full = new SocialAppTickets(Clock.fixed(Instant.EPOCH, ZoneOffset.UTC));
        String first = full.issue(CHALLENGE, PROFILE);
        String second = full.issue(CHALLENGE, PROFILE);
        for (int i = 2; i <= SocialAppTickets.MAX_TICKETS; i++) {
            full.issue(CHALLENGE, PROFILE);
        }
        assertThat(full.redeem(first, "verifier")).isEmpty();
        assertThat(full.redeem(second, "verifier")).isPresent();
    }
}
