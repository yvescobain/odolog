package com.odolog.app.user.dto.response;

/** 카카오 로그인을 쓸 수 있는지 */
public record SocialLoginStatusResponse(boolean enabled) {
}
