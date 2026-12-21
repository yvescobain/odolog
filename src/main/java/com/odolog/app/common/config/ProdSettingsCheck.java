package com.odolog.app.common.config;

import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * 운영 필수 설정 검사. 빠졌거나 비었으면 기동 실패
 * 메일 칸은 풀지 못한 ${…} 를 글자 그대로 받아 조용히 뜨고, 빈 값은 어느 칸이든 통과해서
 */
@Component
@Profile("prod")
public class ProdSettingsCheck {

    static final List<String> REQUIRED = List.of(
            "spring.datasource.username",
            "spring.datasource.password",
            "spring.mail.username",
            "spring.mail.password",
            "odolog.app.base-url",
            "odolog.cors.allowed-origins");

    static final String BASE_URL = "odolog.app.base-url";

    public ProdSettingsCheck(Environment environment) {
        List<String> problems = new ArrayList<>();
        for (String key : REQUIRED) {
            String value = valueOf(environment, key);
            if (value == null || value.isBlank() || value.contains("${")) {
                problems.add(key + " 없음");
            }
        }

        // 메일 링크의 주소. http 면 secure 쿠키가 안 붙고, 끝의 / 는 링크를 // 로 만듦
        String baseUrl = valueOf(environment, BASE_URL);
        if (baseUrl != null && !baseUrl.isBlank() && !baseUrl.contains("${")
                && (!baseUrl.startsWith("https://") || baseUrl.endsWith("/"))) {
            problems.add(BASE_URL + " 는 https:// 로 시작하고 / 로 끝나지 않아야 함");
        }

        // 값은 싣지 않음. 비밀번호가 로그에 남지 않게
        if (!problems.isEmpty()) {
            throw new IllegalStateException("운영 설정 확인 실패: " + String.join(", ", problems));
        }
    }

    /** 풀지 못한 자리표시자는 없는 값 */
    private static String valueOf(Environment environment, String key) {
        try {
            return environment.getProperty(key);
        } catch (IllegalArgumentException unresolved) {
            return null;
        }
    }
}
