package com.odolog.app.user;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 카카오 로그인 서버와의 통신. 로그인 화면 주소, 인가 코드 → 회원번호·이메일
 * 받은 토큰은 저장하지 않음. 누구인지 한 번 확인하는 데만 씀
 */
@Component
public class KakaoClient {

    private static final Logger log = LoggerFactory.getLogger(KakaoClient.class);

    static final String AUTHORIZE_URL = "https://kauth.kakao.com/oauth/authorize";
    static final String TOKEN_URL = "https://kauth.kakao.com/oauth/token";
    static final String USER_URL = "https://kapi.kakao.com/v2/user/me";

    /** 응답 없는 카카오에 요청 스레드가 묶이지 않게 */
    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private static final Pattern KAKAO_ERROR_CODE = Pattern.compile("KOE\\d+");

    private final RestClient restClient;
    private final String clientId;
    private final String clientSecret;
    private final String redirectUri;

    @Autowired
    public KakaoClient(@Value("${odolog.kakao.client-id}") String clientId,
                       @Value("${odolog.kakao.client-secret}") String clientSecret,
                       @Value("${odolog.kakao.redirect-uri}") String redirectUri) {
        this(RestClient.builder().requestFactory(requestFactory()), clientId, clientSecret, redirectUri);
    }

    /** 테스트가 가짜 카카오를 끼우는 자리 */
    KakaoClient(RestClient.Builder builder, String clientId, String clientSecret, String redirectUri) {
        this.restClient = builder.build();
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.redirectUri = redirectUri;
    }

    /** 키가 없으면 카카오 로그인만 꺼짐. 나머지는 그대로 동작 */
    public boolean isEnabled() {
        return !clientId.isBlank() && !clientSecret.isBlank();
    }

    /** 사용자를 보낼 카카오 로그인 화면. state 는 돌아왔을 때 같은 브라우저인지 맞춰 볼 값 */
    public URI authorizeUri(String state) {
        return UriComponentsBuilder.fromUriString(AUTHORIZE_URL)
                .queryParam("response_type", "code")
                .queryParam("client_id", "{clientId}")
                .queryParam("redirect_uri", "{redirectUri}")
                .queryParam("state", "{state}")
                .encode()
                .buildAndExpand(clientId, redirectUri, state)
                .toUri();
    }

    /** 인가 코드로 누구인지 확인. 쓴 코드·만료·카카오 장애면 빈 값 */
    public Optional<KakaoProfile> fetchProfile(String code) {
        try {
            TokenResponse token = requestToken(code);
            if (token == null || token.accessToken() == null) {
                log.warn("카카오 토큰 응답에 access_token 없음");
                return Optional.empty();
            }
            UserResponse user = requestUser(token.accessToken());
            if (user == null || user.id() == null) {
                log.warn("카카오 사용자 응답에 id 없음");
                return Optional.empty();
            }
            return Optional.of(new KakaoProfile(user.id().toString(), verifiedEmail(user.account())));
        } catch (RestClientResponseException e) {
            // 본문은 남기지 않음. 오류 문구에 인가 코드가 섞여 옴
            log.warn("카카오 요청 실패: HTTP {} {}", e.getStatusCode().value(), kakaoErrorCode(e));
            return Optional.empty();
        } catch (RestClientException e) {
            log.warn("카카오 연결 실패: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    private TokenResponse requestToken(String code) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "authorization_code");
        form.add("client_id", clientId);
        form.add("client_secret", clientSecret);
        form.add("redirect_uri", redirectUri);
        form.add("code", code);
        return restClient.post().uri(TOKEN_URL)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(TokenResponse.class);
    }

    private UserResponse requestUser(String accessToken) {
        return restClient.get().uri(USER_URL)
                .headers(headers -> headers.setBearerAuth(accessToken))
                .retrieve()
                .body(UserResponse.class);
    }

    /** 카카오가 본인 확인을 마쳤고(verified) 다른 카카오계정으로 넘어가지 않은(valid) 주소만 */
    private static String verifiedEmail(KakaoAccount account) {
        if (account == null || !Boolean.TRUE.equals(account.emailVerified())
                || !Boolean.TRUE.equals(account.emailValid())) {
            // 주소는 남기지 않음. 동의항목 설정 문제인지 카카오계정 문제인지 가르는 값만
            log.warn("카카오 이메일을 쓸 수 없음: 계정정보={}, 이메일={}, 동의필요={}, 유효={}, 인증={}",
                    account != null, account != null && account.email() != null,
                    account == null ? null : account.emailNeedsAgreement(),
                    account == null ? null : account.emailValid(),
                    account == null ? null : account.emailVerified());
            return null;
        }
        return account.email();
    }

    private static String kakaoErrorCode(RestClientResponseException e) {
        Matcher matcher = KAKAO_ERROR_CODE.matcher(e.getResponseBodyAsString());
        return matcher.find() ? matcher.group() : "(코드 없음)";
    }

    private static JdkClientHttpRequestFactory requestFactory() {
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(TIMEOUT).build());
        factory.setReadTimeout(TIMEOUT);
        return factory;
    }

    /** 우리가 쓰는 것만. verifiedEmail 은 믿을 수 있는 주소가 없으면 null */
    public record KakaoProfile(String id, String verifiedEmail) {
    }

    private record TokenResponse(@JsonProperty("access_token") String accessToken) {
    }

    private record UserResponse(Long id, @JsonProperty("kakao_account") KakaoAccount account) {
    }

    private record KakaoAccount(String email,
                                @JsonProperty("email_needs_agreement") Boolean emailNeedsAgreement,
                                @JsonProperty("is_email_valid") Boolean emailValid,
                                @JsonProperty("is_email_verified") Boolean emailVerified) {
    }
}
