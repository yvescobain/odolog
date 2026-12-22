package com.odolog.app.user.dto.response;

import com.odolog.app.user.domain.CompanionColor;
import com.odolog.app.user.domain.CompanionShape;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.UnitSystem;
import com.odolog.app.user.domain.User;

/** 숫자 id 미포함(규칙 9-1). 가입 순서 노출 방지 */
public record UserResponse(
        String email,
        String nickname,
        Language language,
        String timeZone,
        String currency,
        UnitSystem unitSystem,
        /** 주 1회 정비 알림 메일 */
        boolean reminderEmail,
        CompanionShape companionShape,
        CompanionColor companionColor
) {

    public static UserResponse from(User user) {
        return new UserResponse(
                user.getEmail(),
                user.getNickname(),
                user.getLanguage(),
                user.getTimeZone(),
                user.getCurrency(),
                user.getUnitSystem(),
                user.isReminderEmail(),
                user.getCompanionShape(),
                user.getCompanionColor()
        );
    }
}
