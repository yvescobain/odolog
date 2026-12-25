package com.odolog.app.user.dto.request;

import com.odolog.app.common.validation.InputLimits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 로그인한 계정에 카카오 연결. 로그인 수단이 하나 늘어나는 일이라 비밀번호 확인 */
public record SocialLinkRequest(

        @NotBlank
        @Size(max = InputLimits.MAX_PASSWORD_LENGTH)
        String currentPassword
) {
}
