package com.odolog.app.user;

import com.odolog.app.user.domain.SocialProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.util.Optional;

/**
 * iOS 화면 시험용 카카오 대역. bootTestRun 에 --odolog.fake-kakao=이메일 을 넘길 때만
 * 카카오 화면 없이 곧바로 돌아오고, 늘 그 이메일의 같은 사람
 */
@Component
@Primary
@ConditionalOnProperty("odolog.fake-kakao")
class FakeKakaoClient extends KakaoClient {

    private final String email;

    FakeKakaoClient(@Value("${odolog.fake-kakao}") String email) {
        super("fake", "fake", "fake");
        this.email = email;
    }

    @Override
    public URI authorizeUri(String state) {
        return URI.create("/api/auth/kakao/callback?code=fake&state=" + state);
    }

    @Override
    public Optional<SocialProfile> fetchProfile(String code) {
        return Optional.of(new SocialProfile(SocialProvider.KAKAO, "fake-kakao", email));
    }
}
