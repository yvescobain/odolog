package com.odolog.app.common.mail;

/** 메일의 종류. 이미 쓰는 사람이 계정을 되찾거나 지키는 메일은 예비분까지 씀 */
public enum MailKind {

    SIGN_UP(false),
    PASSWORD_RESET(true),
    EMAIL_CHANGE(true),
    SHARE_INVITE(false),
    REMINDER(false);

    private final boolean usesReserve;

    MailKind(boolean usesReserve) {
        this.usesReserve = usesReserve;
    }

    boolean usesReserve() {
        return usesReserve;
    }
}
