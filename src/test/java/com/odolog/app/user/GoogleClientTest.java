package com.odolog.app.user;

import com.odolog.app.user.domain.SocialProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/** 진짜 구글 없이 주고받는 모양만 */
@ExtendWith(OutputCaptureExtension.class)
class GoogleClientTest {

    private static final String REDIRECT_URI = "http://localhost:8080/api/auth/google/callback";
    private static final Instant NOW = Instant.parse("2026-12-26T00:00:00Z");
    private static final long LATER = NOW.getEpochSecond() + 3600;

    private MockRestServiceServer google;
    private GoogleClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        google = MockRestServiceServer.bindTo(builder).build();
        client = client(builder, "my-id", "my-secret");
    }

    private static GoogleClient client(RestClient.Builder builder, String id, String secret) {
        return new GoogleClient(builder, id, secret, REDIRECT_URI, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    @DisplayName("로그인 화면 주소: 이메일만 청하고, 계정을 고르게 하고, 값은 인코딩한다")
    void authorizeUri() {
        assertThat(client.authorizeUri("a+b&c").toString()).isEqualTo(
                "https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=my-id"
                        + "&redirect_uri=http%3A%2F%2Flocalhost%3A8080%2Fapi%2Fauth%2Fgoogle%2Fcallback"
                        + "&scope=openid%20email&prompt=select_account&state=a%2Bb%26c");
    }

    @Test
    @DisplayName("코드를 내고 받은 id_token 에서 회원번호와 주소를 읽는다")
    void profile() {
        google.expect(requestTo(GoogleClient.TOKEN_URL)).andExpect(method(HttpMethod.POST))
                .andExpect(content().formDataContains(Map.of("grant_type", "authorization_code", "client_id", "my-id",
                        "client_secret", "my-secret", "redirect_uri", REDIRECT_URI, "code", "the-code")))
                .andRespond(withSuccess(token(claims("minsu@gmail.com", "true", "")), MediaType.APPLICATION_JSON));

        assertThat(client.fetchProfile("the-code"))
                .contains(new SocialProfile(SocialProvider.GOOGLE, "1098", "minsu@gmail.com"));
        google.verify();
    }

    @ParameterizedTest
    @CsvSource({
            "Minsu@Gmail.com, true, '', true",
            // 회사·학교가 구글에 맡긴 도메인
            "minsu@odolog.dev, true, 'odolog.dev', true",
            // 다른 메일로 만든 구글 계정. 지금 그 주소의 주인인지 구글도 모름
            "minsu@naver.com, true, '', false",
            "minsu@notgmail.com, true, '', false",
            "minsu@gmail.com.evil.com, true, '', false",
            "minsu@gmail.com, false, '', false",
            "minsu@odolog.dev, false, 'odolog.dev', false",
    })
    @DisplayName("구글이 주인을 보증하는 주소만 믿고, 나머지는 주소 없음으로")
    void trustsOnlyGoogleHostedEmail(String email, String verified, String hosted, boolean trusted) {
        String hd = hosted.isEmpty() ? "" : ",\"hd\":\"" + hosted + "\"";
        respond(token(claims(email, verified, hd)));

        assertThat(client.fetchProfile("c"))
                .contains(new SocialProfile(SocialProvider.GOOGLE, "1098", trusted ? email : null));
    }

    @Test
    @DisplayName("이메일이 아예 없어도 회원번호는 확인된 것")
    void withoutEmail() {
        respond(token("{\"iss\":\"accounts.google.com\",\"aud\":\"my-id\",\"exp\":" + LATER + ",\"sub\":\"1098\"}"));
        assertThat(client.fetchProfile("c")).contains(new SocialProfile(SocialProvider.GOOGLE, "1098", null));
    }

    @Test
    @DisplayName("다른 앱에 준 것·다른 곳이 준 것·만료된 것·회원번호 없는 것은 받지 않는다")
    void rejectsForeignTokens() {
        String good = claims("minsu@gmail.com", "true", "");
        for (String bad : new String[] {
                good.replace("my-id", "other-app"),
                good.replace("https://accounts.google.com", "https://evil.example"),
                good.replace(String.valueOf(LATER), String.valueOf(NOW.getEpochSecond())),
                good.replace("\"sub\":\"1098\"", "\"sub\":\"\""),
                good.replace("\"sub\":\"1098\",", ""),
                "{}"}) {
            google.reset();
            respond(token(bad));
            assertThat(client.fetchProfile("c")).as(bad).isEmpty();
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"id_token\":\"\"}", "{\"id_token\":\"a.b\"}", "{\"id_token\":\"a.%%%.c\"}",
            "{\"id_token\":\"a.bm90IGpzb24.c\"}", "{\"id_token\":\"a.bnVsbA.c\"}"})
    @DisplayName("모양이 틀린 답이면 500 이 아니라 실패")
    void malformed(String body) {
        respond(body);
        assertThat(client.fetchProfile("c")).isEmpty();
    }

    @Test
    @DisplayName("쓴 코드·장애면 실패이고, 로그에는 오류 이름만 남는다")
    void failures(CapturedOutput output) {
        google.expect(requestTo(GoogleClient.TOKEN_URL)).andRespond(withStatus(HttpStatus.BAD_REQUEST)
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"error\": \"invalid_grant\", \"error_description\": \"secret-code-1234\"}"));
        assertThat(client.fetchProfile("c")).isEmpty();
        assertThat(output).contains("HTTP 400 invalid_grant").doesNotContain("secret-code-1234");

        google.reset();
        google.expect(requestTo(GoogleClient.TOKEN_URL)).andRespond(withException(new IOException("timeout")));
        assertThat(client.fetchProfile("c")).isEmpty();
    }

    @Test
    @DisplayName("키가 하나라도 비면 꺼진다")
    void enabled() {
        assertThat(client.isEnabled()).isTrue();
        assertThat(client(RestClient.builder(), "", "s").isEnabled()).isFalse();
        assertThat(client(RestClient.builder(), "i", " ").isEnabled()).isFalse();
    }

    private void respond(String body) {
        google.expect(requestTo(GoogleClient.TOKEN_URL)).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    private static String claims(String email, String verified, String extra) {
        return "{\"iss\":\"https://accounts.google.com\",\"aud\":\"my-id\",\"exp\":" + LATER + ",\"sub\":\"1098\","
                + "\"email\":\"" + email + "\",\"email_verified\":" + verified + extra + "}";
    }

    private static String token(String claims) {
        String payload = Base64.getUrlEncoder().withoutPadding().encodeToString(claims.getBytes(StandardCharsets.UTF_8));
        return "{\"access_token\":\"t\",\"id_token\":\"head." + payload + ".sign\"}";
    }
}
