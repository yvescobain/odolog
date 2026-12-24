package com.odolog.app.user;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class LinkTokenTest {

    @Test
    @DisplayName("토큰은 매번 다르고 256비트다 — 맞힐 수 있으면 메일 없이 남의 비밀번호를 바꾼다")
    void randomAndLong() {
        Set<String> tokens = new HashSet<>();
        for (int i = 0; i < 1000; i++) {
            tokens.add(LinkToken.generate());
        }

        assertThat(tokens).hasSize(1000);
        // 32바이트를 주소에 쓸 수 있는 글자로
        assertThat(tokens).allMatch(token -> token.matches("[A-Za-z0-9_-]{43}"));
    }

    @Test
    @DisplayName("해시는 같은 토큰이면 같고, 원본을 담지 않는다")
    void hash() {
        assertThat(LinkToken.hash("a")).isEqualTo(LinkToken.hash("a")).isNotEqualTo(LinkToken.hash("b"));
        assertThat(LinkToken.hash("raw-token")).doesNotContain("raw-token");
    }
}
