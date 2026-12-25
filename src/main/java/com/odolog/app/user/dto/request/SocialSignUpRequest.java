package com.odolog.app.user.dto.request;

import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.user.domain.CompanionColor;
import com.odolog.app.user.domain.CompanionShape;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.UnitSystem;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** 카카오로 가입. 이메일·카카오 회원번호는 받지 않음, 세션에 둔 카카오의 답이 정함 */
public record SocialSignUpRequest(

        @NotBlank
        @Size(max = 30)
        @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
        String nickname,

        // 아래는 선택. SignUpRequest 와 같음
        Language language,

        @Size(max = 64)
        String timeZone,

        @Size(max = 3)
        String currency,

        UnitSystem unitSystem,

        CompanionShape companionShape,

        CompanionColor companionColor
) {
}
