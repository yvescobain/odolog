package com.odolog.app;

import org.springframework.boot.SpringApplication;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * E2E(Playwright) 용 백엔드. `./gradlew bootTestRun` 으로 뜬다
 * 테스트 설정(src/test/resources) 그대로라 DB 는 odolog_test, 뜰 때마다 빈 스키마(create-drop)
 * 운영 DB·평소 개발 서버(8080)와 섞이지 않게 포트도 따로
 */
public class TestOdoLogApplication {

    public static void main(String[] args) {
        // 기본값. --args 로 같은 키를 넘기면 그쪽이 이김(예: 운영 한도 잠금 확인 --odolog.rate-limit.max-attempts=10)
        List<String> defaults = List.of(
                "--server.port=18080",
                // E2E 화면은 5174. 평소 개발 서버(5173)와 겹치지 않게
                "--odolog.cors.allowed-origins=http://localhost:5174",
                // 단위 테스트는 끄지만 E2E 는 운영처럼 켬
                "--odolog.csrf.enabled=true",
                "--odolog.app.base-url=http://localhost:5174",
                "--odolog.mail.log-link-on-failure=true",
                // 메일 서버가 없어 가입 링크는 로그에만. E2E 가 이 파일에서 자기 주소의 링크를 찾음
                "--logging.file.name=build/e2e-backend.log",
                // 한 IP 에서 테스트마다 새 계정을 만듦. 운영 한도(10)면 열한 번째 가입부터 429
                "--odolog.rate-limit.max-attempts=1000",
                // 같은 이유로 하루 횟수도. 같은 주소로 곧바로 다시 요청하는 시험이 있어 1분 간격도 끔
                "--odolog.rate-limit.mail-requests-per-ip-daily=1000",
                "--odolog.rate-limit.resend-wait-seconds=0",
                // 화면이 보내는 요청마다 SQL 이 찍히면 실패 로그를 읽기 어려움
                "--logging.level.org.hibernate.SQL=info",
                "--logging.level.org.hibernate.orm.jdbc.bind=info",
                "--spring.jpa.show-sql=false");

        List<String> all = new ArrayList<>();
        for (String option : defaults) {
            // 같은 키를 넘겼으면 기본값 생략. 둘 다 넣으면 스프링이 "1000,10" 으로 합쳐 읽음
            String key = option.substring(0, option.indexOf('=') + 1);
            if (Arrays.stream(args).noneMatch(arg -> arg.startsWith(key))) {
                all.add(option);
            }
        }
        all.addAll(Arrays.asList(args));

        SpringApplication.from(OdoLogApplication::main).run(all.toArray(String[]::new));
    }
}
