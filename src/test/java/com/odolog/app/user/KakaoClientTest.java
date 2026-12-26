package com.odolog.app.user;

import com.odolog.app.user.domain.SocialProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/** 가짜 카카오 서버로 요청 모양과 응답 해석을 봄. 진짜 카카오에는 연결하지 않음 */
@ExtendWith(OutputCaptureExtension.class)
class KakaoClientTest {

    private static final String REDIRECT_URI = "http://localhost:8080/api/auth/kakao/callback";

    private MockRestServiceServer kakao;
    private KakaoClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        kakao = MockRestServiceServer.bindTo(builder).build();
        client = new KakaoClient(builder, "my-key", "my-secret", REDIRECT_URI);
    }

    @Test
    @DisplayName("로그인 화면 주소에 키·돌아올 주소·state 가 인코딩되어 실리고 시크릿은 실리지 않는다")
    void authorizeUri() {
        assertThat(client.authorizeUri("a+b&c").toString()).isEqualTo(
                "https://kauth.kakao.com/oauth/authorize?response_type=code&client_id=my-key"
                        + "&redirect_uri=http%3A%2F%2Flocalhost%3A8080%2Fapi%2Fauth%2Fkakao%2Fcallback&state=a%2Bb%26c");
    }

    @Test
    @DisplayName("코드를 토큰으로 바꾸고, 그 토큰으로 회원번호와 인증된 이메일을 받는다")
    void fetchProfile() {
        kakao.expect(requestTo(KakaoClient.TOKEN_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().formDataContains(Map.of(
                        "grant_type", "authorization_code",
                        "client_id", "my-key",
                        "client_secret", "my-secret",
                        "redirect_uri", REDIRECT_URI,
                        "code", "the-code")))
                .andRespond(withSuccess("""
                        {"token_type":"bearer","access_token":"the-token","expires_in":43199}""",
                        MediaType.APPLICATION_JSON));
        kakao.expect(requestTo(KakaoClient.USER_URL))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", "Bearer the-token"))
                .andRespond(withSuccess(userJson("true", "true"), MediaType.APPLICATION_JSON));

        assertThat(client.fetchProfile("the-code"))
                .contains(new SocialProfile(SocialProvider.KAKAO, "4123456789", "minsu@example.com"));
        kakao.verify();
    }

    @ParameterizedTest
    @DisplayName("인증되지 않았거나 만료됐거나 표시가 없는 이메일은 버린다 — 믿으면 남의 계정에 연결됨")
    @ValueSource(strings = {
            "{\"id\":1,\"kakao_account\":{\"email\":\"a@b.com\",\"is_email_valid\":true,\"is_email_verified\":false}}",
            "{\"id\":1,\"kakao_account\":{\"email\":\"a@b.com\",\"is_email_valid\":false,\"is_email_verified\":true}}",
            "{\"id\":1,\"kakao_account\":{\"email\":\"a@b.com\"}}",
            "{\"id\":1,\"kakao_account\":{\"email_needs_agreement\":true}}",
            "{\"id\":1}"})
    void untrustedEmailIsDropped(String body, CapturedOutput output) {
        tokenSucceeds();
        kakao.expect(requestTo(KakaoClient.USER_URL)).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThat(client.fetchProfile("the-code")).contains(new SocialProfile(SocialProvider.KAKAO, "1", null));
        // 이유는 남기되 주소는 남기지 않음
        assertThat(output).contains("카카오 이메일을 쓸 수 없음").doesNotContain("a@b.com");
    }

    @Test
    @DisplayName("이미 쓴 코드면 빈 값이고, 로그에 카카오 오류 번호만 남고 코드·시크릿은 남지 않는다")
    void usedCode(CapturedOutput output) {
        kakao.expect(requestTo(KakaoClient.TOKEN_URL)).andRespond(withStatus(HttpStatus.BAD_REQUEST)
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"error\":\"invalid_grant\",\"error_code\":\"KOE320\","
                        + "\"error_description\":\"authorization code not found for code=the-code\"}"));

        assertThat(client.fetchProfile("the-code")).isEmpty();
        assertThat(output).contains("HTTP 400 KOE320").doesNotContain("the-code").doesNotContain("my-secret");
    }

    @Test
    @DisplayName("카카오에 연결하지 못하거나 사용자 조회가 실패하거나 답에 필요한 값이 없으면 빈 값이다")
    void failures() {
        kakao.expect(requestTo(KakaoClient.TOKEN_URL)).andRespond(withException(new IOException("timeout")));
        assertThat(client.fetchProfile("c1")).isEmpty();

        kakao.reset();
        tokenSucceeds();
        kakao.expect(requestTo(KakaoClient.USER_URL)).andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        assertThat(client.fetchProfile("c2")).isEmpty();

        kakao.reset();
        kakao.expect(requestTo(KakaoClient.TOKEN_URL)).andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        assertThat(client.fetchProfile("c3")).isEmpty();

        kakao.reset();
        tokenSucceeds();
        kakao.expect(requestTo(KakaoClient.USER_URL)).andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        assertThat(client.fetchProfile("c4")).isEmpty();
    }

    @Test
    @DisplayName("키나 시크릿이 비면 카카오 로그인이 꺼진다")
    void disabledWithoutKeys() {
        assertThat(client.isEnabled()).isTrue();
        assertThat(new KakaoClient("", "my-secret", REDIRECT_URI).isEnabled()).isFalse();
        assertThat(new KakaoClient("my-key", " ", REDIRECT_URI).isEnabled()).isFalse();
    }

    private void tokenSucceeds() {
        kakao.expect(requestTo(KakaoClient.TOKEN_URL))
                .andRespond(withSuccess("{\"access_token\":\"the-token\"}", MediaType.APPLICATION_JSON));
    }

    private static String userJson(String valid, String verified) {
        return """
                {"id":4123456789,"connected_at":"2026-12-25T01:00:00Z","kakao_account":{
                "email_needs_agreement":false,"is_email_valid":%s,"is_email_verified":%s,
                "email":"minsu@example.com"}}""".formatted(valid, verified);
    }
}
