package com.odolog.app.user.domain;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class CommonPasswordsTest {

    @ParameterizedTest
    @DisplayName("목록에 있으면 흔하다 — 대소문자와 끝에 붙인 기호는 무시")
    @ValueSource(strings = {"password", "PassWord", "12345678", "qwer1234", "qwer1234!", "1q2w3e4r!!",
            "password1234", "dkssudgktpdy", "비밀번호1234"})
    void common(String password) {
        assertThat(CommonPasswords.contains(password)).isTrue();
    }

    @ParameterizedTest
    @DisplayName("목록에 없으면 통과 — 흔한 단어가 들어 있어도 전체가 다르면 막지 않는다")
    @ValueSource(strings = {"garage-2741", "my password is long", "파란 자동차 열쇠", "!!!!!!!!!", "newpassword1234"})
    void uncommon(String password) {
        assertThat(CommonPasswords.contains(password)).isFalse();
    }
}
