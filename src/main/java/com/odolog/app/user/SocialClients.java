package com.odolog.app.user;

import com.odolog.app.user.domain.SocialProvider;
import org.springframework.stereotype.Component;

/** 어느 로그인이면 누구와 통신할지. 종류를 더하고 여기를 빠뜨리면 컴파일이 안 됨 */
@Component
public class SocialClients {

    private final KakaoClient kakaoClient;

    public SocialClients(KakaoClient kakaoClient) {
        this.kakaoClient = kakaoClient;
    }

    public SocialClient of(SocialProvider provider) {
        return switch (provider) {
            case KAKAO -> kakaoClient;
        };
    }
}
