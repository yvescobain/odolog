package com.odolog.app;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 테스트 설정(src/test/resources/application.yml)은 운영 설정을 통째로 가린다 — 테스트가 운영 DB 를
 * 지울 수 없게 일부러 그렇게 둔다. 대가로 세션·페이지 같은 값은 양쪽에 따로 적혀 있어, 한쪽만 고치면
 * 테스트와 E2E 가 운영과 다른 설정으로 돈다. 그 값들이 같은지 여기서 본다
 */
class ConfigParityTest {

    /** 양쪽이 같아야 하는 키. 환경마다 다른 값(DB·메일·secure·CORS)은 넣지 않는다 */
    private static final List<String> SHARED_KEYS = List.of(
            "server.servlet.session.timeout",
            "server.servlet.session.cookie.name",
            "server.servlet.session.cookie.http-only",
            "server.servlet.session.cookie.same-site",
            "server.servlet.session.cookie.max-age",
            "spring.data.web.pageable.max-page-size",
            "spring.jpa.open-in-view",
            "spring.jpa.properties.hibernate.default_batch_fetch_size",
            "spring.jpa.properties.hibernate.dialect",
            "spring.jackson.deserialization.accept-float-as-int",
            "spring.jackson.mapper.allow-coercion-of-scalars",
            "spring.session.jdbc.initialize-schema",
            "spring.session.jdbc.flush-mode");

    @Test
    @DisplayName("운영과 테스트 설정이 세션·쿠키·페이지 상한·JSON 변환 규칙에서 같다")
    void sharedKeysMatch() throws IOException {
        Map<String, Object> main = load(Path.of("src/main/resources/application.yml"));
        Map<String, Object> test = load(Path.of("src/test/resources/application.yml"));

        for (String key : SHARED_KEYS) {
            assertThat(String.valueOf(lookup(test, key))).as(key).isEqualTo(String.valueOf(lookup(main, key)));
            assertThat(lookup(main, key)).as(key + " 가 운영 설정에 없음").isNotNull();
        }
    }

    @Test
    @DisplayName("운영 프로파일은 프록시가 넘긴 주소·https 여부를 반영한다 — 빠지면 HSTS 가 안 나가고 시도 제한이 프록시 IP 하나로 센다")
    void prodTrustsProxyHeaders() throws IOException {
        Map<String, Object> prod = load(Path.of("src/main/resources/application-prod.yml"));

        assertThat(lookup(prod, "server.forward-headers-strategy")).isEqualTo("native");
        // 믿을 프록시를 넓히면 밖에서 헤더 한 줄로 IP 를 바꿈. 기본값(사설·루프백) 유지
        assertThat(lookup(prod, "server.tomcat.remoteip.internal-proxies")).isNull();
    }

    @Test
    @DisplayName("운영은 루프백에서만 받고, 메일 자격증명이 빠지면 뜨지 않는다")
    void prodBindsLoopbackAndRequiresMail() throws IOException {
        Map<String, Object> prod = load(Path.of("src/main/resources/application-prod.yml"));

        // 8080 이 밖에 열리면 https·프록시·접근 로그를 건너뛰는 길
        assertThat(lookup(prod, "server.address")).isEqualTo("${SERVER_ADDRESS:127.0.0.1}");
        // 기본값이 있으면 메일 없이 떠서 가입을 아무도 못 끝냄
        assertThat(lookup(prod, "spring.mail.username")).isEqualTo("${MAIL_USERNAME}");
        assertThat(lookup(prod, "spring.mail.password")).isEqualTo("${MAIL_PASSWORD}");
    }

    @Test
    @DisplayName("프로파일 없이 떠도 운영에 안전하다 — 개발 편의(SQL·바인딩 로그, 문서, 재설정 링크 로그)는 dev 에만")
    void baseConfigIsSafeWithoutProfile() throws IOException {
        Map<String, Object> main = load(Path.of("src/main/resources/application.yml"));

        assertThat(lookup(main, "logging.level.org.hibernate.orm.jdbc.bind")).isEqualTo("info");
        assertThat(lookup(main, "logging.level.org.hibernate.SQL")).isEqualTo("info");
        assertThat(lookup(main, "spring.jpa.show-sql")).isNotEqualTo(true);
        assertThat(lookup(main, "springdoc.api-docs.enabled")).isEqualTo(false);
        assertThat(lookup(main, "springdoc.swagger-ui.enabled")).isEqualTo(false);
        assertThat(lookup(main, "odolog.mail.log-link-on-failure")).isEqualTo(false);
        assertThat(lookup(main, "server.servlet.session.cookie.secure")).isEqualTo("${SESSION_COOKIE_SECURE:true}");
    }

    private Map<String, Object> load(Path path) throws IOException {
        try (InputStream in = Files.newInputStream(path)) {
            return new Yaml().load(in);
        }
    }

    @SuppressWarnings("unchecked")
    private Object lookup(Map<String, Object> map, String dottedKey) {
        // 점이 든 키(로거 이름 org.hibernate.SQL)는 키 하나. 남은 부분 전체로 먼저 찾음
        if (map.containsKey(dottedKey)) {
            return map.get(dottedKey);
        }
        for (int dot = dottedKey.indexOf('.'); dot > 0; dot = dottedKey.indexOf('.', dot + 1)) {
            if (map.get(dottedKey.substring(0, dot)) instanceof Map<?, ?> child) {
                Object found = lookup((Map<String, Object>) child, dottedKey.substring(dot + 1));
                if (found != null) {
                    return found;
                }
            }
        }
        return null;
    }
}
