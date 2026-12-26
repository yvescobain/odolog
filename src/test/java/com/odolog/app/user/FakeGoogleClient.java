package com.odolog.app.user;

import com.odolog.app.user.domain.SocialProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.time.Clock;
import java.util.Optional;

/** iOS 화면 시험용 구글 대역. bootTestRun 에 --odolog.fake-google=이메일 을 넘길 때만(FakeKakaoClient 와 같음) */
@Component
@Primary
@ConditionalOnProperty("odolog.fake-google")
class FakeGoogleClient extends GoogleClient {

    private final String email;

    FakeGoogleClient(@Value("${odolog.fake-google}") String email) {
        super(SocialHttp.builder(), "fake", "fake", "fake", Clock.systemUTC());
        this.email = email;
    }

    @Override
    public URI authorizeUri(String state) {
        return URI.create("/api/auth/google/callback?code=fake&state=" + state);
    }

    @Override
    public Optional<SocialProfile> fetchProfile(String code) {
        return Optional.of(new SocialProfile(SocialProvider.GOOGLE, "fake-google", email));
    }
}
