package com.odolog.app.user.dto.request;

import com.odolog.app.common.validation.InputLimits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 외부 로그인 연결·끊기. 로그인 수단이 바뀌는 일이라 비밀번호 확인 */
public record SocialLinkRequest(

        @NotBlank
        @Size(max = InputLimits.MAX_PASSWORD_LENGTH)
        String currentPassword
) {
}
