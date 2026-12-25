package com.odolog.app.user;

import com.odolog.app.common.auth.ClientIp;
import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.auth.LoginSessionRegistry;
import com.odolog.app.common.auth.LoginUser;
import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import com.odolog.app.user.KakaoClient.KakaoProfile;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.SocialLinkRequest;
import com.odolog.app.user.dto.request.SocialSignUpRequest;
import com.odolog.app.user.dto.response.SocialLinkStartResponse;
import com.odolog.app.user.dto.response.SocialLinkStatusResponse;
import com.odolog.app.user.dto.response.SocialLoginStatusResponse;
import com.odolog.app.user.dto.response.UserResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.Optional;

/**
 * 카카오 로그인. start·callback 은 화면이 fetch 하지 않고 브라우저가 직접 여는 주소라
 * JSON 이 아니라 언제나 화면으로 돌려보냄. 로그인 실패는 /login?social=, 내 정보의 연결 결과는 /me?kakao= 로
 */
@RestController
@RequestMapping("/api/auth/kakao")
public class SocialLoginController {

    private static final Logger log = LoggerFactory.getLogger(SocialLoginController.class);

    /** 우리 화면에서 시작한 로그인인지 맞춰 볼 값. 없으면 남이 자기 카카오로 로그인시키는 링크를 만들 수 있음 */
    static final String STATE_COOKIE = "odolog-kakao-state";
    private static final String COOKIE_PATH = "/api/auth/kakao";
    private static final Duration VALID = Duration.ofMinutes(10);

    private static final String IP_KEY_PREFIX = "kakao-ip:";

    /** 닉네임을 기다리는 가입. 카카오가 확인해 준 값이라 화면을 거치지 않고 세션에만 */
    static final String PENDING_ID = "kakaoSignUpId";
    static final String PENDING_EMAIL = "kakaoSignUpEmail";
    static final String PENDING_EXPIRES_AT = "kakaoSignUpExpiresAt";

    /** 내 정보에서 시작한 연결의 state 앞머리. 세션이 사라져도 로그인·가입으로 흘러가지 않게 */
    private static final String LINK_STATE_PREFIX = "link.";

    /** 비밀번호를 확인한 연결 시도. state 까지 같아야 그 시도 */
    static final String LINK_STATE = "kakaoLinkState";
    static final String LINK_PASSWORD = "kakaoLinkPassword";
    static final String LINK_EXPIRES_AT = "kakaoLinkExpiresAt";

    private final KakaoClient kakaoClient;
    private final SocialLoginService socialLoginService;
    private final LoginService loginService;
    private final UserService userService;
    private final LoginAttemptLimiter attemptLimiter;
    private final LoginSessionRegistry sessionRegistry;
    private final String baseUrl;
    private final boolean secureCookie;
    private final Clock clock;

    // 스프링이 쓸 생성자 지정. 아래 생성자는 테스트의 시계 주입용
    @Autowired
    public SocialLoginController(KakaoClient kakaoClient, SocialLoginService socialLoginService,
                                 LoginService loginService, UserService userService,
                                 LoginAttemptLimiter attemptLimiter, LoginSessionRegistry sessionRegistry,
                                 @Value("${odolog.app.base-url}") String baseUrl,
                                 @Value("${server.servlet.session.cookie.secure:false}") boolean secureCookie) {
        this(kakaoClient, socialLoginService, loginService, userService, attemptLimiter, sessionRegistry, baseUrl, secureCookie,
                Clock.systemDefaultZone());
    }

    SocialLoginController(KakaoClient kakaoClient, SocialLoginService socialLoginService,
                          LoginService loginService, UserService userService,
                          LoginAttemptLimiter attemptLimiter, LoginSessionRegistry sessionRegistry,
                          String baseUrl, boolean secureCookie, Clock clock) {
        this.kakaoClient = kakaoClient;
        this.socialLoginService = socialLoginService;
        this.loginService = loginService;
        this.userService = userService;
        this.attemptLimiter = attemptLimiter;
        this.sessionRegistry = sessionRegistry;
        this.baseUrl = baseUrl;
        this.secureCookie = secureCookie;
        this.clock = clock;
    }

    /** 버튼을 보일지. 서버에 키가 없으면 false */
    @GetMapping
    public SocialLoginStatusResponse status() {
        return new SocialLoginStatusResponse(kakaoClient.isEnabled());
    }

    /** 카카오 로그인 화면으로 */
    @GetMapping("/start")
    public ResponseEntity<Void> start() {
        if (!kakaoClient.isEnabled()) {
            return toLogin("failed");
        }
        String state = LinkToken.generate();
        return redirect(kakaoClient.authorizeUri(state), stateCookie(state, VALID));
    }

    @GetMapping("/link")
    public SocialLinkStatusResponse linkStatus(@LoginUser Long userId) {
        return new SocialLinkStatusResponse(socialLoginService.hasKakao(userId));
    }

    /** 로그인한 계정에 연결 시작. 비밀번호를 확인하고 카카오 주소를 돌려줌 */
    @PostMapping("/link")
    public ResponseEntity<SocialLinkStartResponse> startLink(@LoginUser Long userId,
                                                             @Valid @RequestBody SocialLinkRequest request,
                                                             HttpServletRequest httpRequest) {
        if (!kakaoClient.isEnabled()) {
            throw new ResourceNotFoundException(ErrorCode.NOT_FOUND, "카카오 로그인이 꺼져 있습니다.");
        }
        String verifiedHash = userService.verifyPassword(userId, request.currentPassword());

        String state = LINK_STATE_PREFIX + LinkToken.generate();
        HttpSession session = httpRequest.getSession();
        session.setAttribute(LINK_STATE, state);
        session.setAttribute(LINK_PASSWORD, SocialLoginService.fingerprint(verifiedHash));
        session.setAttribute(LINK_EXPIRES_AT, clock.millis() + VALID.toMillis());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, stateCookie(state, VALID).toString())
                .body(new SocialLinkStartResponse(kakaoClient.authorizeUri(state).toString()));
    }

    /** 연결 끊기. 남이 붙인 카카오일 수 있어 그 카카오로 들어온 다른 세션도 함께 종료 */
    @DeleteMapping("/link")
    public ResponseEntity<Void> unlink(@LoginUser Long userId, @Valid @RequestBody SocialLinkRequest request,
                                       HttpServletRequest httpRequest) {
        userService.verifyPassword(userId, request.currentPassword());
        socialLoginService.unlink(userId);
        sessionRegistry.invalidateOthers(userId, httpRequest.getSession(false));
        return ResponseEntity.noContent().build();
    }

    /** 카카오가 돌려보낸 자리 */
    @GetMapping("/callback")
    public ResponseEntity<Void> callback(@RequestParam(required = false) String code,
                                         @RequestParam(required = false) String state,
                                         @RequestParam(required = false) String error,
                                         @CookieValue(name = STATE_COOKIE, required = false) String expectedState,
                                         HttpServletRequest httpRequest) {
        boolean linking = state != null && state.startsWith(LINK_STATE_PREFIX);
        if (!sameState(expectedState, state)) {
            return back(linking, "failed");
        }
        if (error != null) {
            return back(linking, "access_denied".equals(error) ? "cancelled" : "failed");
        }
        if (code == null || code.isBlank()) {
            return back(linking, "failed");
        }

        try {
            // 카카오를 부르기 전에 셈. 가짜 코드로 우리 서버가 카카오를 끝없이 부르지 않게
            attemptLimiter.acquireShared(IP_KEY_PREFIX + ClientIp.of(httpRequest),
                    ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, "로그인 시도가 너무 많습니다.");
        } catch (TooManyRequestsException e) {
            return back(linking, "busy");
        }

        Optional<KakaoProfile> profile = kakaoClient.fetchProfile(code);
        if (profile.isEmpty()) {
            return back(linking, "failed");
        }
        try {
            return linking ? link(state, profile.get(), httpRequest) : enter(profile.get(), httpRequest);
        } catch (ConcurrencyFailureException | DataIntegrityViolationException e) {
            // 두 탭에서 동시에 연결한 경우. 다시 누르면 이미 연결된 계정으로 들어감
            log.warn("카카오 연결이 다른 요청과 겹침: {}", e.getClass().getSimpleName());
            return back(linking, "failed");
        }
    }

    private ResponseEntity<Void> link(String state, KakaoProfile profile, HttpServletRequest httpRequest) {
        HttpSession session = httpRequest.getSession(false);
        if (session == null
                || !(session.getAttribute(SessionConst.LOGIN_USER_ID) instanceof Long userId)
                || !state.equals(session.getAttribute(LINK_STATE))
                || !(session.getAttribute(LINK_PASSWORD) instanceof String passwordFingerprint)
                || !(session.getAttribute(LINK_EXPIRES_AT) instanceof Long expiresAt)
                || expiresAt <= clock.millis()) {
            return back(true, "failed");
        }
        session.removeAttribute(LINK_STATE);
        session.removeAttribute(LINK_PASSWORD);
        session.removeAttribute(LINK_EXPIRES_AT);

        return back(true, switch (socialLoginService.link(userId, passwordFingerprint, profile.id())) {
            case LINKED -> "linked";
            case TAKEN -> "taken";
            case LINKED_TO_ANOTHER -> "another";
            case PASSWORD_CHANGED -> "failed";
        });
    }

    private ResponseEntity<Void> enter(KakaoProfile profile, HttpServletRequest httpRequest) {
        SocialLoginService.Result result = socialLoginService.findOrLink(profile);
        return switch (result.outcome()) {
            case LOGGED_IN -> {
                HttpSession session = loginService.startSession(result.user(), httpRequest);
                if (!socialLoginService.isLinked(result.user().getId(), profile.id())) {
                    session.invalidate();
                    yield toLogin("failed");
                }
                clearPending(session);
                // 로그인 화면이 떠나기 전에 보던 주소로 보내 줌
                yield toScreen("/login");
            }
            case SIGNUP_REQUIRED -> {
                HttpSession session = httpRequest.getSession();
                httpRequest.changeSessionId();
                session.setAttribute(PENDING_ID, profile.id());
                session.setAttribute(PENDING_EMAIL, profile.verifiedEmail());
                session.setAttribute(PENDING_EXPIRES_AT, clock.millis() + VALID.toMillis());
                yield toScreen("/signup/kakao");
            }
            case EMAIL_REQUIRED -> toLogin("email");
            case LINKED_TO_ANOTHER -> toLogin("linked");
        };
    }

    /** 닉네임을 정하고 가입 완료. 그대로 로그인 */
    @PostMapping("/signup")
    public ResponseEntity<UserResponse> signUp(@Valid @RequestBody SocialSignUpRequest request,
                                               HttpServletRequest httpRequest) {
        HttpSession session = httpRequest.getSession(false);
        if (session == null
                || !(session.getAttribute(PENDING_ID) instanceof String kakaoId)
                || !(session.getAttribute(PENDING_EMAIL) instanceof String email)
                || !(session.getAttribute(PENDING_EXPIRES_AT) instanceof Long expiresAt)
                || expiresAt <= clock.millis()) {
            throw new AuthenticationFailedException(ErrorCode.SIGNUP_LINK_INVALID,
                    "카카오 확인이 만료되었습니다. 카카오 로그인을 다시 눌러 주세요.");
        }

        User user = socialLoginService.signUp(kakaoId, email, request);
        clearPending(session);
        loginService.startSession(user, httpRequest);
        return ResponseEntity.status(HttpStatus.CREATED).body(UserResponse.from(user));
    }

    private static void clearPending(HttpSession session) {
        session.removeAttribute(PENDING_ID);
        session.removeAttribute(PENDING_EMAIL);
        session.removeAttribute(PENDING_EXPIRES_AT);
    }

    private static boolean sameState(String expected, String actual) {
        return expected != null && actual != null && !expected.isBlank()
                && MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                        actual.getBytes(StandardCharsets.UTF_8));
    }

    /** 시작한 화면으로 결과를 들고 */
    private ResponseEntity<Void> back(boolean linking, String reason) {
        return linking ? toScreen("/me?kakao=" + reason) : toLogin(reason);
    }

    private ResponseEntity<Void> toLogin(String reason) {
        return toScreen("/login?social=" + reason);
    }

    /** 화면으로. state 는 한 번 쓰고 지움 */
    private ResponseEntity<Void> toScreen(String path) {
        return redirect(URI.create(baseUrl + path), stateCookie("", Duration.ZERO));
    }

    private static ResponseEntity<Void> redirect(URI location, ResponseCookie cookie) {
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(location)
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .build();
    }

    // Lax. Strict 면 카카오에서 돌아올 때 쿠키가 안 실림
    private ResponseCookie stateCookie(String value, Duration maxAge) {
        return ResponseCookie.from(STATE_COOKIE, value)
                .httpOnly(true).secure(secureCookie).sameSite("Lax").path(COOKIE_PATH).maxAge(maxAge).build();
    }
}
