package com.odolog.app.user.dto.response;

/** 앱의 카카오 로그인·연결 결과. user 는 로그인됐을 때만 */
public record SocialAppResponse(String outcome, UserResponse user) {

    public static SocialAppResponse of(String outcome) {
        return new SocialAppResponse(outcome, null);
    }
}
