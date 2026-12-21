package com.odolog.app.common.validation;

import com.odolog.app.common.exception.type.InvalidRequestException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InputTextTest {

    @Test
    @DisplayName("선택 입력은 앞뒤 공백을 지우고, 비면 null 로 바꾼다 — 전각 공백까지")
    void optionalStripsAndBlanksToNull() {
        assertThat(InputText.optional(null)).isNull();
        assertThat(InputText.optional("   ")).isNull();
        assertThat(InputText.optional("　")).isNull();
        assertThat(InputText.optional("  엔진오일 교체 ")).isEqualTo("엔진오일 교체");
    }

    @Test
    @DisplayName("strip() 이 남기는 NBSP·폭 없는 공백·BOM 도 지운다 — 화면에 빈 칸으로 보이는 닉네임 방지")
    void stripsInvisibleSpaces() {
        assertThat(InputText.optional("\u00a0")).isNull();
        assertThat(InputText.optional("\u200b\ufeff")).isNull();
        assertThat(InputText.optional("\u202f메모\u2007")).isEqualTo("메모");
        // 가운데 NBSP 는 글자 사이라 남김
        assertThat(InputText.optional("a\u00a0b")).isEqualTo("a\u00a0b");
        assertThatThrownBy(() -> InputText.required("\u00a0", "nickname"))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    @DisplayName("번호판은 가운데 공백까지 지운다 — '33나 3333' 이 '33나3333' 과 다른 차로 들어가지 않게")
    void plateNumberRemovesInnerSpaces() {
        assertThat(InputText.plateNumber(" 33나 3333 ", "plateNumber")).isEqualTo("33나3333");
        assertThat(InputText.plateNumber("AB12 CDE", "plateNumber")).isEqualTo("AB12CDE");
        assertThat(InputText.plateNumber("33나　3333", "plateNumber")).isEqualTo("33나3333");
        // 부분 수정에서 안 보낸 번호판은 그대로 null
        assertThat(InputText.plateNumber(null, "plateNumber")).isNull();
        assertThatThrownBy(() -> InputText.plateNumber("  ", "plateNumber"))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    @DisplayName("짝 없는 서로게이트만 '?' 로 바꾸고 짝이 맞는 이모지는 그대로 둔다")
    void optionalReplacesUnpairedSurrogates() {
        assertThat(InputText.optional("a\uD83Db")).isEqualTo("a?b");
        assertThat(InputText.optional("세차 🚗")).isEqualTo("세차 🚗");
    }

    @Test
    @DisplayName("보이지 않는 글자만 있는 필수 입력은 거절한다 — 한글 채움 문자·ZWJ·이형 선택자·점자 빈칸")
    void requiredRejectsOnlyInvisibleCharacters() {
        for (String invisible : new String[]{"\u3164", "\uFFA0", "\u115F", "\u2800", "\u200D", "\uFE0F", "\u3164\u200D\u3164", "\uDB40\uDC67\uDB40\uDC7F"}) {
            assertThatThrownBy(() -> InputText.required(invisible, "nickname"))
                    .isInstanceOf(InvalidRequestException.class);
            assertThatThrownBy(() -> InputText.plateNumber(invisible, "plateNumber"))
                    .isInstanceOf(InvalidRequestException.class);
        }

        // 보이는 글자가 하나라도 있으면 그대로. 합성 이모지의 ZWJ 는 지우지 않음
        assertThat(InputText.required("\u3164가", "nickname")).isEqualTo("\u3164가");
        assertThat(InputText.required("👨\u200D👩\u200D👧", "nickname")).isEqualTo("👨\u200D👩\u200D👧");
    }

    @Test
    @DisplayName("보이지 않는 글자 목록의 나머지도 하나씩 거절한다 — 한글 중성 채움·조합 무시·이형 선택자 앞뒤 끝·보충 이형 선택자")
    void requiredRejectsEveryInvisibleKind() {
        String[] invisibles = {
                "\u1160", "\u034F", "\uFE00", "\uFE0F",
                // U+E0100, U+E01EF(보충 이형 선택자 처음과 끝)
                new String(Character.toChars(0xE0100)), new String(Character.toChars(0xE01EF)),
                // 서식 문자(글자 방향 표시)
                "\u200E", "\u2060",
                // 탭·줄바꿈이 가운데 있는 공백 덩어리
                "\u3000\t\u3164"
        };
        for (String invisible : invisibles) {
            assertThatThrownBy(() -> InputText.required(invisible, "nickname"))
                    .as(Integer.toHexString(invisible.codePointAt(0)))
                    .isInstanceOfSatisfying(InvalidRequestException.class,
                            e -> assertThat(e.getField()).isEqualTo("nickname"));
        }

        // 범위 바로 밖의 글자는 보이는 글자
        assertThat(InputText.required("\uFDFF", "nickname")).isEqualTo("\uFDFF");
        assertThat(InputText.required(new String(Character.toChars(0xE01F0)), "nickname")).isNotNull();
    }

    @Test
    @DisplayName("null 은 세 함수 모두 null 로 돌려준다 — 부분 수정의 '안 보냄'")
    void nullPassesThrough() {
        assertThat(InputText.required(null, "nickname")).isNull();
        assertThat(InputText.plateNumber(null, "plateNumber")).isNull();
        assertThat(InputText.optional(null)).isNull();
        assertThat(InputText.strip(null)).isNull();
    }

    @Test
    @DisplayName("빈 문자열과 공백뿐인 필수 입력은 거절한다")
    void requiredRejectsEmpty() {
        assertThatThrownBy(() -> InputText.required("", "nickname")).isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> InputText.required(" \u00A0 ", "nickname")).isInstanceOf(InvalidRequestException.class);
    }

    @Test
    @DisplayName("서로게이트가 끝에 홀로 있거나, 앞이 높은 쪽인데 뒤가 낮은 쪽이 아니거나, 낮은 쪽만 있어도 '?'")
    void optionalUnpairedSurrogateShapes() {
        assertThat(InputText.optional("a\uD83D")).isEqualTo("a?");
        assertThat(InputText.optional("\uD83Dx")).isEqualTo("?x");
        assertThat(InputText.optional("\uDE97a")).isEqualTo("?a");
        assertThat(InputText.optional("\uD83D\uD83D\uDE97")).isEqualTo("?\uD83D\uDE97");
    }

    @Test
    @DisplayName("번호판은 탭·NBSP·전각 공백·폭 없는 공백·BOM 을 가운데서도 지운다")
    void plateRemovesEveryBlank() {
        assertThat(InputText.plateNumber("12\t가\u00A0 34\u3000\u200B5\uFEFF6", "plateNumber")).isEqualTo("12가3456");
    }

    @Test
    @DisplayName("가운데의 탭(공백 글자가 아닌 공백)·NBSP(공백 아닌 공백 글자)도 보이지 않는 글자로 센다")
    void invisibleCountsWhitespaceAndSpaceCharsInTheMiddle() {
        assertThatThrownBy(() -> InputText.required("\u3164\t\u3164", "nickname")).isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> InputText.required("\u3164\u00A0\u3164", "nickname")).isInstanceOf(InvalidRequestException.class);
    }

    @Test
    @DisplayName("보통 글자 뒤의 짝 없는 낮은 서로게이트도 ? 로 — 앞 글자와 짝으로 묶지 않는다")
    void optionalLowSurrogateAfterNormalChar() {
        assertThat(InputText.optional("a\uDE97")).isEqualTo("a?");
    }
}
