package com.odolog.app.user;

import java.net.URI;
import java.util.Optional;

/**
 * 외부 로그인 한 곳과의 통신. 곳마다 다른 것(주소·응답 모양·믿을 수 있는 이메일의 조건)만 여기 뒤에
 * 시도 제한·state·세션·연결 규칙은 SocialLoginController·SocialLoginService 한 벌
 */
public interface SocialClient {

    /** 키가 없으면 그 로그인만 꺼짐 */
    boolean isEnabled();

    /** 사용자를 보낼 로그인 화면. state 는 돌아왔을 때 같은 브라우저인지 맞춰 볼 값 */
    URI authorizeUri(String state);

    /** 인가 코드로 누구인지 확인. 쓴 코드·만료·그쪽 장애면 빈 값 */
    Optional<SocialProfile> fetchProfile(String code);
}
