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
import com.odolog.app.user.domain.SocialProvider;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.SocialAppRequest;
import com.odolog.app.user.dto.request.SocialLinkRequest;
import com.odolog.app.user.dto.request.SocialSignUpRequest;
import com.odolog.app.user.dto.response.SocialAppResponse;
import com.odolog.app.user.dto.response.SocialLinkStartResponse;
import com.odolog.app.user.dto.response.SocialLinkStatusResponse;
import com.odolog.app.user.dto.response.SocialLoginStatusResponse;
import com.odolog.app.user.dto.response.UserResponse;
import jakarta.servlet.http.Cookie;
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
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.WebUtils;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * 외부 로그인(/api/auth/kakao …). 어느 곳이든 같은 길을 지나고, 곳마다 다른 것은 SocialClient 뒤에
 * start·callback 은 화면이 fetch 하지 않고 브라우저가 직접 여는 주소라
 * JSON 이 아니라 언제나 화면으로 돌려보냄. 로그인 실패는 /login?social={이유}&via={provider}, 내 정보의 연결 결과는 /me?{provider}= 로
 * iOS 앱은 start?app= 으로 시작해 odolog://{provider} 로 교환권을 받고 app/login·app/link 에서 바꿈
 */
@RestController
@RequestMapping("/api/auth/{provider}")
public class SocialLoginController {

    private static final Logger log = LoggerFactory.getLogger(SocialLoginController.class);

    private static final Duration VALID = Duration.ofMinutes(10);

    /** 닉네임을 기다리는 가입. 그쪽이 확인해 준 값이라 화면을 거치지 않고 세션에만 */
    static final String PENDING_PROVIDER = "socialSignUpProvider";
    static final String PENDING_ID = "socialSignUpId";
    static final String PENDING_EMAIL = "socialSignUpEmail";
    static final String PENDING_EXPIRES_AT = "socialSignUpExpiresAt";

    /** 내 정보에서 시작한 연결의 state 앞머리. 세션이 사라져도 로그인·가입으로 흘러가지 않게 */
    private static final String LINK_STATE_PREFIX = "link.";

    /** 앱에서 시작한 state 앞머리. 뒤에 challenge(SHA-256 16진수)와 난수 */
    private static final String APP_STATE_PREFIX = "app.";
    private static final Pattern APP_CHALLENGE = Pattern.compile("[0-9a-f]{64}");
    /** 로그인 창이 닫히며 앱이 받는 주소 */
    private static final String APP_SCHEME = "odolog://";

    /** 비밀번호를 확인한 연결 시도. 곳과 state 까지 같아야 그 시도 */
    static final String LINK_PROVIDER = "socialLinkProvider";
    static final String LINK_STATE = "socialLinkState";
    static final String LINK_PASSWORD = "socialLinkPassword";
    static final String LINK_EXPIRES_AT = "socialLinkExpiresAt";

    private final SocialClients clients;
    private final SocialLoginService socialLoginService;
    private final LoginService loginService;
    private final UserService userService;
    private final LoginAttemptLimiter attemptLimiter;
    private final LoginSessionRegistry sessionRegistry;
    private final SocialAppTickets appTickets;
    private final String baseUrl;
    private final boolean secureCookie;
    private final Clock clock;

    // 스프링이 쓸 생성자 지정. 아래 생성자는 테스트의 시계 주입용
    @Autowired
    public SocialLoginController(SocialClients clients, SocialLoginService socialLoginService,
                                 LoginService loginService, UserService userService,
                                 LoginAttemptLimiter attemptLimiter, LoginSessionRegistry sessionRegistry,
                                 SocialAppTickets appTickets,
                                 @Value("${odolog.app.base-url}") String baseUrl,
                                 @Value("${server.servlet.session.cookie.secure:false}") boolean secureCookie) {
        this(clients, socialLoginService, loginService, userService, attemptLimiter, sessionRegistry,
                appTickets, baseUrl, secureCookie, Clock.systemDefaultZone());
    }

    SocialLoginController(SocialClients clients, SocialLoginService socialLoginService,
                          LoginService loginService, UserService userService,
                          LoginAttemptLimiter attemptLimiter, LoginSessionRegistry sessionRegistry,
                          SocialAppTickets appTickets, String baseUrl, boolean secureCookie, Clock clock) {
        this.clients = clients;
        this.socialLoginService = socialLoginService;
        this.loginService = loginService;
        this.userService = userService;
        this.attemptLimiter = attemptLimiter;
        this.sessionRegistry = sessionRegistry;
        this.appTickets = appTickets;
        this.baseUrl = baseUrl;
        this.secureCookie = secureCookie;
        this.clock = clock;
    }

    /** 버튼을 보일지. 서버에 키가 없으면 false */
    @GetMapping
    public SocialLoginStatusResponse status(@PathVariable("provider") String path) {
        return new SocialLoginStatusResponse(clientOf(path).isEnabled(), true);
    }

    /** 그쪽 로그인 화면으로. app 은 앱만 아는 값의 해시 */
    @GetMapping("/start")
    public ResponseEntity<Void> start(@PathVariable("provider") String path,
                                      @RequestParam(required = false) String app) {
        SocialProvider provider = SocialProvider.fromPath(path);
        SocialClient client = clients.of(provider);
        if (app != null && !APP_CHALLENGE.matcher(app).matches()) {
            return toApp(provider, "result=failed");
        }
        if (!client.isEnabled()) {
            return app == null ? toLogin(provider, "failed") : toApp(provider, "result=failed");
        }
        String state = (app == null ? "" : APP_STATE_PREFIX + app + ".") + LinkToken.generate();
        return redirect(client.authorizeUri(state), stateCookie(provider, state, VALID));
    }

    @GetMapping("/link")
    public SocialLinkStatusResponse linkStatus(@LoginUser Long userId, @PathVariable("provider") String path) {
        return new SocialLinkStatusResponse(socialLoginService.hasLinked(userId, SocialProvider.fromPath(path)));
    }

    /** 로그인한 계정에 연결 시작. 비밀번호를 확인하고 그쪽 주소를 돌려줌 */
    @PostMapping("/link")
    public ResponseEntity<SocialLinkStartResponse> startLink(@LoginUser Long userId,
                                                             @PathVariable("provider") String path,
                                                             @Valid @RequestBody SocialLinkRequest request,
                                                             HttpServletRequest httpRequest) {
        SocialProvider provider = SocialProvider.fromPath(path);
        SocialClient client = clients.of(provider);
        if (!client.isEnabled()) {
            throw new ResourceNotFoundException(ErrorCode.NOT_FOUND, provider.displayName() + " 로그인이 꺼져 있습니다.");
        }
        String verifiedHash = userService.verifyPassword(userId, request.currentPassword());

        String state = LINK_STATE_PREFIX + LinkToken.generate();
        HttpSession session = httpRequest.getSession();
        session.setAttribute(LINK_PROVIDER, provider.name());
        session.setAttribute(LINK_STATE, state);
        session.setAttribute(LINK_PASSWORD, SocialLoginService.fingerprint(verifiedHash));
        session.setAttribute(LINK_EXPIRES_AT, clock.millis() + VALID.toMillis());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, stateCookie(provider, state, VALID).toString())
                .body(new SocialLinkStartResponse(client.authorizeUri(state).toString()));
    }

    /** 연결 끊기. 남이 붙인 연결일 수 있어 그 연결로 들어온 다른 세션도 함께 종료 */
    @DeleteMapping("/link")
    public ResponseEntity<Void> unlink(@LoginUser Long userId, @PathVariable("provider") String path,
                                       @Valid @RequestBody SocialLinkRequest request,
                                       HttpServletRequest httpRequest) {
        SocialProvider provider = SocialProvider.fromPath(path);
        userService.verifyPassword(userId, request.currentPassword());
        socialLoginService.unlink(userId, provider);
        sessionRegistry.invalidateOthers(userId, httpRequest.getSession(false));
        return ResponseEntity.noContent().build();
    }

    /** 그쪽이 돌려보낸 자리 */
    @GetMapping("/callback")
    public ResponseEntity<Void> callback(@PathVariable("provider") String path,
                                         @RequestParam(required = false) String code,
                                         @RequestParam(required = false) String state,
                                         @RequestParam(required = false) String error,
                                         HttpServletRequest httpRequest) {
        SocialProvider provider = SocialProvider.fromPath(path);
        Cookie expected = WebUtils.getCookie(httpRequest, stateCookieName(provider));
        if (!sameState(expected == null ? null : expected.getValue(), state)) {
            return back(provider, state, "failed");
        }
        if (error != null) {
            return back(provider, state, "access_denied".equals(error) ? "cancelled" : "failed");
        }
        if (code == null || code.isBlank()) {
            return back(provider, state, "failed");
        }

        try {
            // 그쪽을 부르기 전에 셈. 가짜 코드로 우리 서버가 그쪽을 끝없이 부르지 않게
            attemptLimiter.acquireShared(provider.path() + "-ip:" + ClientIp.of(httpRequest),
                    ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, "로그인 시도가 너무 많습니다.");
        } catch (TooManyRequestsException e) {
            return back(provider, state, "busy");
        }

        Optional<SocialProfile> profile = clients.of(provider).fetchProfile(code);
        if (profile.isEmpty()) {
            return back(provider, state, "failed");
        }
        if (startsWith(state, APP_STATE_PREFIX)) {
            // 이 요청은 로그인 창의 것이라 세션을 만들지 않음. 계정을 찾는 일도 교환할 때
            String challenge = state.substring(APP_STATE_PREFIX.length(), state.lastIndexOf('.'));
            return toApp(provider, "ticket=" + appTickets.issue(challenge, profile.get()));
        }
        try {
            return startsWith(state, LINK_STATE_PREFIX)
                    ? back(provider, state, link(state, profile.get(), httpRequest))
                    : toScreenAfter(provider, enter(profile.get(), httpRequest));
        } catch (ConcurrencyFailureException | DataIntegrityViolationException e) {
            // 두 탭에서 동시에 연결한 경우. 다시 누르면 이미 연결된 계정으로 들어감
            log.warn("{} 연결이 다른 요청과 겹침: {}", provider.displayName(), e.getClass().getSimpleName());
            return back(provider, state, "failed");
        }
    }

    /** 교환권으로 로그인. 처음 온 사람이면 세션에 적어 두고 닉네임을 기다림(POST /signup) */
    @PostMapping("/app/login")
    public SocialAppResponse appLogin(@PathVariable("provider") String path, @Valid @RequestBody SocialAppRequest request,
                                      HttpServletRequest httpRequest) {
        SocialProvider provider = SocialProvider.fromPath(path);
        Optional<SocialProfile> profile = redeem(provider, request);
        if (profile.isEmpty()) {
            return SocialAppResponse.of("FAILED");
        }
        try {
            return enter(profile.get(), httpRequest)
                    .map(result -> new SocialAppResponse(result.outcome().name(),
                            result.user() == null ? null : UserResponse.from(result.user())))
                    .orElseGet(() -> SocialAppResponse.of("FAILED"));
        } catch (ConcurrencyFailureException | DataIntegrityViolationException e) {
            log.warn("앱의 {} 로그인이 다른 요청과 겹침: {}", provider.displayName(), e.getClass().getSimpleName());
            return SocialAppResponse.of("FAILED");
        }
    }

    /** 교환권으로 연결. 앱이 POST /link 로 비밀번호를 확인해 둔 세션에서만 */
    @PostMapping("/app/link")
    public SocialAppResponse appLink(@LoginUser Long userId, @PathVariable("provider") String path,
                                     @Valid @RequestBody SocialAppRequest request, HttpServletRequest httpRequest) {
        SocialProvider provider = SocialProvider.fromPath(path);
        Optional<SocialProfile> profile = redeem(provider, request);
        HttpSession session = httpRequest.getSession(false);
        if (profile.isEmpty() || session == null
                || !(session.getAttribute(LINK_STATE) instanceof String state)) {
            return SocialAppResponse.of("FAILED");
        }
        try {
            return SocialAppResponse.of(link(state, profile.get(), httpRequest).toUpperCase(Locale.ROOT));
        } catch (ConcurrencyFailureException | DataIntegrityViolationException e) {
            log.warn("앱의 {} 연결이 다른 요청과 겹침: {}", provider.displayName(), e.getClass().getSimpleName());
            return SocialAppResponse.of("FAILED");
        }
    }

    /** 다른 곳의 교환권이면 없는 것과 같음 */
    private Optional<SocialProfile> redeem(SocialProvider provider, SocialAppRequest request) {
        return appTickets.redeem(request.ticket(), request.verifier())
                .filter(profile -> profile.provider() == provider);
    }

    /** 연결 결과. 웹은 /me?{provider}= 에, 앱은 응답에 */
    private String link(String state, SocialProfile profile, HttpServletRequest httpRequest) {
        HttpSession session = httpRequest.getSession(false);
        if (session == null
                || !(session.getAttribute(SessionConst.LOGIN_USER_ID) instanceof Long userId)
                || !profile.provider().name().equals(session.getAttribute(LINK_PROVIDER))
                || !state.equals(session.getAttribute(LINK_STATE))
                || !(session.getAttribute(LINK_PASSWORD) instanceof String passwordFingerprint)
                || !(session.getAttribute(LINK_EXPIRES_AT) instanceof Long expiresAt)
                || expiresAt <= clock.millis()) {
            return "failed";
        }
        session.removeAttribute(LINK_PROVIDER);
        session.removeAttribute(LINK_STATE);
        session.removeAttribute(LINK_PASSWORD);
        session.removeAttribute(LINK_EXPIRES_AT);

        return switch (socialLoginService.link(userId, passwordFingerprint, profile)) {
            case LINKED -> "linked";
            case TAKEN -> "taken";
            case LINKED_TO_ANOTHER -> "another";
            case PASSWORD_CHANGED -> "failed";
        };
    }

    /** 세션까지 만든 결과. 만드는 사이 연결이 끊겼으면 빈 값 */
    private Optional<SocialLoginService.Result> enter(SocialProfile profile, HttpServletRequest httpRequest) {
        SocialLoginService.Result result = socialLoginService.findOrLink(profile);
        if (result.outcome() == SocialLoginService.Outcome.LOGGED_IN) {
            HttpSession session = loginService.startSession(result.user(), httpRequest);
            if (!socialLoginService.isLinked(result.user().getId(), profile)) {
                session.invalidate();
                return Optional.empty();
            }
            clearPending(session);
        }
        if (result.outcome() == SocialLoginService.Outcome.SIGNUP_REQUIRED) {
            HttpSession session = httpRequest.getSession();
            httpRequest.changeSessionId();
            session.setAttribute(PENDING_PROVIDER, profile.provider().name());
            session.setAttribute(PENDING_ID, profile.id());
            session.setAttribute(PENDING_EMAIL, profile.verifiedEmail());
            session.setAttribute(PENDING_EXPIRES_AT, clock.millis() + VALID.toMillis());
        }
        return Optional.of(result);
    }

    private ResponseEntity<Void> toScreenAfter(SocialProvider provider,
                                               Optional<SocialLoginService.Result> entered) {
        if (entered.isEmpty()) {
            return toLogin(provider, "failed");
        }
        return switch (entered.get().outcome()) {
            // 로그인 화면이 떠나기 전에 보던 주소로 보내 줌
            case LOGGED_IN -> toScreen(provider, "/login");
            case SIGNUP_REQUIRED -> toScreen(provider, "/signup/" + provider.path());
            case EMAIL_REQUIRED -> toLogin(provider, "email");
            case LINKED_TO_ANOTHER -> toLogin(provider, "linked");
        };
    }

    /** 닉네임을 정하고 가입 완료. 그대로 로그인 */
    @PostMapping("/signup")
    public ResponseEntity<UserResponse> signUp(@PathVariable("provider") String path,
                                               @Valid @RequestBody SocialSignUpRequest request,
                                               HttpServletRequest httpRequest) {
        SocialProvider provider = SocialProvider.fromPath(path);
        HttpSession session = httpRequest.getSession(false);
        if (session == null
                || !provider.name().equals(session.getAttribute(PENDING_PROVIDER))
                || !(session.getAttribute(PENDING_ID) instanceof String providerUserId)
                || !(session.getAttribute(PENDING_EMAIL) instanceof String email)
                || !(session.getAttribute(PENDING_EXPIRES_AT) instanceof Long expiresAt)
                || expiresAt <= clock.millis()) {
            throw new AuthenticationFailedException(ErrorCode.SIGNUP_LINK_INVALID,
                    provider.displayName() + " 확인이 만료되었습니다. 로그인을 다시 눌러 주세요.");
        }

        User user = socialLoginService.signUp(new SocialProfile(provider, providerUserId, email), request);
        clearPending(session);
        loginService.startSession(user, httpRequest);
        return ResponseEntity.status(HttpStatus.CREATED).body(UserResponse.from(user));
    }

    private SocialClient clientOf(String path) {
        return clients.of(SocialProvider.fromPath(path));
    }

    private static void clearPending(HttpSession session) {
        session.removeAttribute(PENDING_PROVIDER);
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
    private ResponseEntity<Void> back(SocialProvider provider, String state, String reason) {
        if (startsWith(state, APP_STATE_PREFIX)) {
            return toApp(provider, "result=" + reason);
        }
        return startsWith(state, LINK_STATE_PREFIX)
                ? toScreen(provider, "/me?" + provider.path() + "=" + reason)
                : toLogin(provider, reason);
    }

    private static boolean startsWith(String state, String prefix) {
        return state != null && state.startsWith(prefix);
    }

    /** 앱으로. 로그인 창이 이 주소를 보고 닫힘 */
    private ResponseEntity<Void> toApp(SocialProvider provider, String query) {
        return redirect(URI.create(APP_SCHEME + provider.path() + "?" + query), stateCookie(provider, "", Duration.ZERO));
    }

    private ResponseEntity<Void> toLogin(SocialProvider provider, String reason) {
        return toScreen(provider, "/login?social=" + reason + "&via=" + provider.path());
    }

    /** 화면으로. state 는 한 번 쓰고 지움 */
    private ResponseEntity<Void> toScreen(SocialProvider provider, String path) {
        return redirect(URI.create(baseUrl + path), stateCookie(provider, "", Duration.ZERO));
    }

    private static ResponseEntity<Void> redirect(URI location, ResponseCookie cookie) {
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(location)
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .build();
    }

    /**
     * 우리 화면에서 시작한 로그인인지 맞춰 볼 값. 없으면 남이 자기 계정으로 로그인시키는 링크를 만들 수 있음
     * 이름과 경로가 곳마다 달라 한 곳의 state 를 다른 곳에서 쓰지 못함
     */
    private static String stateCookieName(SocialProvider provider) {
        return "odolog-" + provider.path() + "-state";
    }

    // Lax. Strict 면 그쪽에서 돌아올 때 쿠키가 안 실림
    private ResponseCookie stateCookie(SocialProvider provider, String value, Duration maxAge) {
        return ResponseCookie.from(stateCookieName(provider), value)
                .httpOnly(true).secure(secureCookie).sameSite("Lax")
                .path("/api/auth/" + provider.path()).maxAge(maxAge).build();
    }
}
