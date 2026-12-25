package com.odolog.app.user.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 앱이 로그인 창에서 받은 교환권. verifier 는 시작할 때 해시만 보낸 원래 값 */
public record SocialAppRequest(

        @NotBlank
        @Size(max = 100)
        String ticket,

        @NotBlank
        @Size(max = 100)
        String verifier
) {
}
