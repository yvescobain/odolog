package com.odolog.app.user;

import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.time.Duration;

/** 외부 로그인 서버를 부르는 공통 설정. 응답 없는 그쪽에 요청 스레드가 묶이지 않게 */
final class SocialHttp {

    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private SocialHttp() {
    }

    static RestClient.Builder builder() {
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(TIMEOUT).build());
        factory.setReadTimeout(TIMEOUT);
        return RestClient.builder().requestFactory(factory);
    }
}
