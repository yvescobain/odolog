package com.odolog.app.user.dto.request;

import com.odolog.app.user.domain.CompanionColor;
import com.odolog.app.user.domain.CompanionShape;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.UnitSystem;
import com.odolog.app.common.validation.InputLimits;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** 전부 선택. null 은 유지 */
public record UpdateProfileRequest(

        @Size(min = 1, max = 30)
        @Pattern(regexp = InputLimits.SINGLE_LINE_TEXT, message = "줄바꿈·제어 문자는 쓸 수 없습니다")
        @Pattern(regexp = ".*\\S.*", message = "공백만으로는 설정할 수 없습니다")
        String nickname,

        Language language,

        // 목록 검사는 엔티티. 여기서는 컬럼 길이만
        @Size(max = 64)
        String timeZone,

        @Size(max = 3)
        String currency,

        UnitSystem unitSystem,

        /** 주 1회 정비 알림 메일 */
        Boolean reminderEmail,

        /** 캐릭터 모양(NONE 은 숨김)·색 */
        CompanionShape companionShape,

        CompanionColor companionColor
) {

    /** 알림 설정을 건드리지 않는 수정 */
    public UpdateProfileRequest(String nickname, Language language, String timeZone, String currency, UnitSystem unitSystem) {
        this(nickname, language, timeZone, currency, unitSystem, null, null, null);
    }

    /** 캐릭터를 건드리지 않는 수정 */
    public UpdateProfileRequest(String nickname, Language language, String timeZone, String currency, UnitSystem unitSystem,
                                Boolean reminderEmail) {
        this(nickname, language, timeZone, currency, unitSystem, reminderEmail, null, null);
    }
}
