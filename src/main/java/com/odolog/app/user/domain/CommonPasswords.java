package com.odolog.app.user.domain;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * 유출 목록에 흔한 비밀번호. 새로 정할 때만 거절(가입·변경·재설정)
 * 로그인에는 쓰지 않음. 이미 쓰던 사람이 못 들어옴
 */
public final class CommonPasswords {

    private static final String RESOURCE = "/security/common-passwords.txt";

    /** 끝에 붙은 기호. "qwer1234!" 는 "qwer1234" 와 같은 추측 */
    private static final Pattern TRAILING_SYMBOLS = Pattern.compile("[^\\p{L}\\p{N}]+$");

    /** 전부 소문자, 8자 이상 */
    private static final Set<String> PASSWORDS = load();

    private CommonPasswords() {
    }

    public static boolean contains(String password) {
        String lower = password.toLowerCase(Locale.ROOT);
        return PASSWORDS.contains(lower)
                || PASSWORDS.contains(TRAILING_SYMBOLS.matcher(lower).replaceFirst(""));
    }

    /** 흔하면 400. BCrypt 전에 호출 */
    public static void reject(String password, String field) {
        if (contains(password)) {
            throw new InvalidRequestException(ErrorCode.COMMON_PASSWORD, "너무 흔한 비밀번호입니다.", field);
        }
    }

    private static Set<String> load() {
        try (InputStream in = CommonPasswords.class.getResourceAsStream(RESOURCE)) {
            if (in == null) {
                throw new IllegalStateException("흔한 비밀번호 목록이 없습니다: " + RESOURCE);
            }
            return new String(in.readAllBytes(), StandardCharsets.UTF_8).lines()
                    .collect(Collectors.toUnmodifiableSet());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
