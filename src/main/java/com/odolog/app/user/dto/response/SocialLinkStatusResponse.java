package com.odolog.app.user.dto.response;

/** 내 계정에 그 외부 로그인이 연결돼 있는지 */
public record SocialLinkStatusResponse(boolean linked) {
}
