package com.odolog.app.user.dto.response;

/** 브라우저가 옮겨 갈 외부 로그인 화면 주소 */
public record SocialLinkStartResponse(String authorizeUrl) {
}
