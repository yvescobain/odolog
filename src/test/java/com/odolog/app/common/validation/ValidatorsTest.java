package com.odolog.app.common.validation;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** 통화 코드 판정과 UTF-8 바이트 상한 */
class ValidatorsTest {

    @Test
    @DisplayName("통화는 JDK 목록의 화폐만 받는다 — null·소문자·모양만 맞는 코드·소수 자리 없는 코드는 거절")
    void currencyCode() {
        assertThat(CurrencyCode.isKnown("KRW")).isTrue();
        assertThat(CurrencyCode.isKnown("USD")).isTrue();
        assertThat(CurrencyCode.isKnown("JPY")).isTrue();
        assertThat(CurrencyCode.isKnown(null)).isFalse();
        assertThat(CurrencyCode.isKnown("")).isFalse();
        assertThat(CurrencyCode.isKnown("krw")).isFalse();
        assertThat(CurrencyCode.isKnown("XYZ")).isFalse();
        assertThat(CurrencyCode.isKnown("XAU")).isFalse();
        assertThat(CurrencyCode.isKnown("XXX")).isFalse();
        assertThat(CurrencyCode.isKnown("XDR")).isFalse();
    }

    @Test
    @DisplayName("바이트 상한은 글자 수가 아니라 UTF-8 바이트로 세고, null 은 통과(빈 값은 다른 검증이 본다)")
    void maxBytes() {
        MaxBytesValidator validator = new MaxBytesValidator();
        MaxBytes limit = new MaxBytes() {
            @Override
            public int value() {
                return 72;
            }

            @Override
            public String message() {
                return "";
            }

            @Override
            public Class<?>[] groups() {
                return new Class<?>[0];
            }

            @SuppressWarnings("unchecked")
            @Override
            public Class<? extends jakarta.validation.Payload>[] payload() {
                return new Class[0];
            }

            @Override
            public Class<? extends java.lang.annotation.Annotation> annotationType() {
                return MaxBytes.class;
            }
        };
        validator.initialize(limit);

        assertThat(validator.isValid(null, null)).isTrue();
        assertThat(validator.isValid("a".repeat(72), null)).isTrue();
        assertThat(validator.isValid("a".repeat(73), null)).isFalse();
        // 한글은 3바이트. 24자 = 72바이트, 25자 = 75바이트
        assertThat(validator.isValid("가".repeat(24), null)).isTrue();
        assertThat(validator.isValid("가".repeat(25), null)).isFalse();
        // 이모지 4바이트. 18개 = 72바이트
        assertThat(validator.isValid("🚗".repeat(18), null)).isTrue();
        assertThat(validator.isValid("🚗".repeat(18) + "a", null)).isFalse();
    }
}
