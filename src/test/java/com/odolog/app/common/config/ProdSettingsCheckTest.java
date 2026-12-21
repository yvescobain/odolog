package com.odolog.app.common.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProdSettingsCheckTest {

    private MockEnvironment complete() {
        return new MockEnvironment()
                .withProperty("spring.datasource.username", "odolog")
                .withProperty("spring.datasource.password", "db-secret")
                .withProperty("spring.mail.username", "mail@odolog.app")
                .withProperty("spring.mail.password", "mail-secret")
                .withProperty("odolog.app.base-url", "https://odolog.app")
                .withProperty("odolog.cors.allowed-origins", "https://odolog.app");
    }

    @Test
    @DisplayName("필수 여섯 칸이 다 있으면 그대로 뜬다")
    void passesWhenComplete() {
        assertThatCode(() -> new ProdSettingsCheck(complete())).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("칸마다 빠지거나 비거나 풀리지 않은 자리표시자면 그 칸 이름으로 기동을 막는다")
    void rejectsEachMissingBlankOrUnresolved() {
        for (String key : ProdSettingsCheck.REQUIRED) {
            for (String bad : new String[]{"", "   ", "${MISSING_VAR}"}) {
                MockEnvironment environment = complete().withProperty(key, bad);
                assertThatThrownBy(() -> new ProdSettingsCheck(environment))
                        .as(key + "=" + bad)
                        .isInstanceOf(IllegalStateException.class)
                        .hasMessageContaining(key + " 없음");
            }
        }
    }

    @Test
    @DisplayName("환경변수가 없어 자리표시자를 못 푸는 메일 계정도 막는다 — 메일 칸은 그대로 두면 조용히 뜬다")
    void rejectsUnresolvableNestedPlaceholder() {
        MockEnvironment environment = complete().withProperty("spring.mail.username", "${MAIL_USERNAME}");

        assertThatThrownBy(() -> new ProdSettingsCheck(environment))
                .hasMessageContaining("spring.mail.username 없음");
    }

    @Test
    @DisplayName("화면 주소는 https 이고 / 로 끝나지 않아야 한다")
    void baseUrlMustBeHttpsWithoutTrailingSlash() {
        for (String bad : new String[]{"http://odolog.app", "https://odolog.app/", "odolog.app"}) {
            MockEnvironment environment = complete().withProperty("odolog.app.base-url", bad);
            assertThatThrownBy(() -> new ProdSettingsCheck(environment))
                    .as(bad)
                    .hasMessageContaining("https://");
        }
    }

    @Test
    @DisplayName("오류 문구에 값을 싣지 않는다 — 비밀번호가 기동 로그에 남지 않게")
    void messageHidesValues() {
        MockEnvironment environment = complete()
                .withProperty("spring.mail.password", "")
                .withProperty("odolog.app.base-url", "http://secret-host.example");

        assertThatThrownBy(() -> new ProdSettingsCheck(environment))
                .hasMessageNotContaining("secret-host")
                .hasMessageNotContaining("db-secret");
    }
}
