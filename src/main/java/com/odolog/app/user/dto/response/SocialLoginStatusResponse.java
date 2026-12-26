package com.odolog.app.user.dto.response;

/** 그 외부 로그인을 쓸 수 있는지. app 은 앱용 흐름을 아는 서버인지, 옛 서버면 칸이 없어 앱이 버튼을 숨김 */
public record SocialLoginStatusResponse(boolean enabled, boolean app) {
}
