package com.odolog.app.user.dto.request;

import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.common.validation.MaxBytes;
import com.odolog.app.user.domain.CompanionColor;
import com.odolog.app.user.domain.CompanionShape;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.UnitSystem;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** 가입 완료. 이메일은 받지 않음, 링크의 토큰이 정함 */
public record SignUpRequest(

        // 발급 토큰은 43자. 넉넉히 두되 수 MB 를 해시하지 않게
        @NotBlank
        @Size(max = 100)
        String token,

        // 바이트 기준 상한. BCrypt 72바이트, 글자 수 기준이면 한글에서 초과
        @NotBlank
        @Size(min = 8)
        @MaxBytes(value = 72, message = "비밀번호는 UTF-8 기준 72바이트를 넘을 수 없습니다 (한글은 글자당 3바이트)")
        String password,

        // 헤더 한 줄에 표시. 줄바꿈·제어 문자 거부(수정과 같은 규칙)
        @NotBlank
        @Size(max = 30)
        @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
        String nickname,

        // 설정 넷은 선택. 안 보내면 엔티티 기본값. 화면이 브라우저 값으로 채움
        Language language,

        @Size(max = 64)
        String timeZone,

        @Size(max = 3)
        String currency,

        UnitSystem unitSystem,

        // 소개 화면에서 꾸며 본 캐릭터. 안 만졌으면 null
        CompanionShape companionShape,

        CompanionColor companionColor
) {

    /** 캐릭터를 고르지 않은 가입 */
    public SignUpRequest(String token, String password, String nickname, Language language, String timeZone,
                         String currency, UnitSystem unitSystem) {
        this(token, password, nickname, language, timeZone, currency, unitSystem, null, null);
    }
}
