package com.odolog.app.user;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.odolog.app.user.domain.SocialProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.time.Clock;
import java.util.Base64;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 구글 로그인 서버와의 통신. 인가 코드를 내면 누구인지 적힌 id_token 이 옴
 * 받은 토큰은 저장하지 않음. 누구인지 한 번 확인하는 데만 씀
 */
@Component
public class GoogleClient implements SocialClient {

    private static final Logger log = LoggerFactory.getLogger(GoogleClient.class);

    static final String AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
    static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final Set<String> ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");

    private static final Pattern ERROR_CODE = Pattern.compile("\"error\"\\s*:\\s*\"([a-z_]{1,40})\"");
    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final RestClient restClient;
    private final String clientId;
    private final String clientSecret;
    private final String redirectUri;
    private final Clock clock;

    @Autowired
    public GoogleClient(@Value("${odolog.google.client-id}") String clientId,
                        @Value("${odolog.google.client-secret}") String clientSecret,
                        @Value("${odolog.google.redirect-uri}") String redirectUri) {
        this(SocialHttp.builder(), clientId, clientSecret, redirectUri, Clock.systemUTC());
    }

    /** 테스트가 가짜 구글과 시계를 끼우는 자리 */
    GoogleClient(RestClient.Builder builder, String clientId, String clientSecret, String redirectUri, Clock clock) {
        this.restClient = builder.build();
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.redirectUri = redirectUri;
        this.clock = clock;
    }

    @Override
    public boolean isEnabled() {
        return !clientId.isBlank() && !clientSecret.isBlank();
    }

    /** 이름·사진은 청하지 않음(profile 없음). 계정이 여럿이면 고르게 함 */
    @Override
    public URI authorizeUri(String state) {
        return UriComponentsBuilder.fromUriString(AUTHORIZE_URL)
                .queryParam("response_type", "code")
                .queryParam("client_id", "{clientId}")
                .queryParam("redirect_uri", "{redirectUri}")
                .queryParam("scope", "{scope}")
                .queryParam("prompt", "select_account")
                .queryParam("state", "{state}")
                .encode()
                .buildAndExpand(clientId, redirectUri, "openid email", state)
                .toUri();
    }

    @Override
    public Optional<SocialProfile> fetchProfile(String code) {
        try {
            TokenResponse token = requestToken(code);
            Claims claims = token == null || token.idToken() == null ? null : claimsOf(token.idToken());
            if (claims == null || !isForUs(claims)) {
                log.warn("구글의 id_token 을 쓸 수 없음");
                return Optional.empty();
            }
            return Optional.of(new SocialProfile(SocialProvider.GOOGLE, claims.sub(), trustedEmail(claims)));
        } catch (RestClientResponseException e) {
            // 본문은 남기지 않음. 오류 이름만
            log.warn("구글 요청 실패: HTTP {} {}", e.getStatusCode().value(), errorCode(e));
            return Optional.empty();
        } catch (RestClientException e) {
            log.warn("구글 연결 실패: {}", e.getClass().getSimpleName());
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

    /**
     * id_token(머리.내용.서명)의 내용. 모양이 틀리면 null
     * 서명은 보지 않음. 화면을 거치지 않고 구글에서 https 로 바로 받은 것만 여기 오기 때문
     * 화면이나 앱이 보낸 id_token 을 받게 되면 서명 확인이 꼭 필요함
     */
    private static Claims claimsOf(String idToken) {
        String[] parts = idToken.split("\\.");
        if (parts.length != 3) {
            return null;
        }
        try {
            return JSON.readValue(Base64.getUrlDecoder().decode(parts[1]), Claims.class);
        } catch (IllegalArgumentException | JacksonException e) {
            return null;
        }
    }

    /** 구글이, 우리 앱에, 지금 쓰라고 준 것인지 */
    private boolean isForUs(Claims claims) {
        return claims.sub() != null && !claims.sub().isBlank()
                && claims.issuer() != null && ISSUERS.contains(claims.issuer())
                && clientId.equals(claims.audience())
                && claims.expiresAt() != null && claims.expiresAt() > clock.instant().getEpochSecond();
    }

    /**
     * 구글이 주인을 보증하는 주소만. Gmail 이거나 회사·학교가 구글에 맡긴 도메인(hd)
     * 다른 메일로 만든 구글 계정은 예전에 한 번 확인했을 뿐이라, 지금은 남이 쓰는 주소일 수 있음
     */
    private static String trustedEmail(Claims claims) {
        String email = claims.email();
        boolean hostedByGoogle = email != null
                && (email.toLowerCase(Locale.ROOT).endsWith("@gmail.com")
                || (claims.hostedDomain() != null && !claims.hostedDomain().isBlank()));
        if (!Boolean.TRUE.equals(claims.emailVerified()) || !hostedByGoogle) {
            // 주소는 남기지 않음
            log.warn("구글 이메일을 쓸 수 없음: 이메일={}, 확인={}, 구글이 맡은 주소={}",
                    email != null, claims.emailVerified(), hostedByGoogle);
            return null;
        }
        return email;
    }

    private static String errorCode(RestClientResponseException e) {
        Matcher matcher = ERROR_CODE.matcher(e.getResponseBodyAsString());
        return matcher.find() ? matcher.group(1) : "(코드 없음)";
    }

    private record TokenResponse(@JsonProperty("id_token") String idToken) {
    }

    private record Claims(@JsonProperty("iss") String issuer,
                          @JsonProperty("aud") String audience,
                          @JsonProperty("exp") Long expiresAt,
                          String sub,
                          String email,
                          @JsonProperty("email_verified") Boolean emailVerified,
                          @JsonProperty("hd") String hostedDomain) {
    }
}
