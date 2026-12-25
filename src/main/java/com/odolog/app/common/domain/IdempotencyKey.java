package com.odolog.app.common.domain;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * 새 기록 하나에 화면이 붙이는 번호(UUID). 답을 못 받아 다시 보내도 두 건이 되지 않게
 * 안 보내면 확인하지 않음. 지금까지의 요청과 같은 동작
 */
public final class IdempotencyKey {

    public static final String HEADER = "Idempotency-Key";
    public static final String COLUMN = "client_key";
    public static final int LENGTH = 36;

    private static final Pattern UUID = Pattern.compile("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");

    private IdempotencyKey() {
    }

    /** 소문자로 맞춘 값. 없으면 null, 모양이 틀리면 400 */
    public static String normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String key = raw.strip().toLowerCase(Locale.ROOT);
        if (!UUID.matcher(key).matches()) {
            throw new InvalidRequestException(ErrorCode.INVALID_PARAMETER,
                    HEADER + " 는 UUID 여야 합니다.", HEADER);
        }
        return key;
    }
}
