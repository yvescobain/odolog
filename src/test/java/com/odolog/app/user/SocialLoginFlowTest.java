package com.odolog.app.user;

import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.user.domain.PasswordResetToken;
import com.odolog.app.user.domain.SocialAccount;
import com.odolog.app.user.domain.SocialProvider;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.PasswordResetConfirmRequest;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.net.URI;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * 카카오 로그인 전체 흐름. 카카오만 대역이고 세션 저장소·필터·DB 는 진짜
 * 이 클래스에 @Transactional 금지. 연결·가입이 커밋된 결과를 봄
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
class SocialLoginFlowTest {

    private static final String SCREEN = "http://localhost:5173";
    /** 화면·앱·카카오 콘솔과 맞춘 값이라 코드의 상수를 쓰지 않고 글자로 */
    private static final String STATE_COOKIE = "odolog-kakao-state";
    private static final String KAKAO_ID = "4123456789";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private SocialAccountRepository socialAccountRepository;

    @Autowired
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Autowired
    private PasswordResetService passwordResetService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private LoginAttemptLimiter attemptLimiter;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private KakaoClient kakaoClient;

    @MockitoBean
    private GoogleClient googleClient;

    @BeforeEach
    void setUp() {
        when(kakaoClient.isEnabled()).thenReturn(true);
        when(kakaoClient.authorizeUri(anyString()))
                .thenAnswer(call -> URI.create("https://kakao.test/authorize?state=" + call.getArgument(0)));
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update("delete from SPRING_SESSION_ATTRIBUTES");
        jdbcTemplate.update("delete from SPRING_SESSION");
        passwordResetTokenRepository.deleteAll();
        socialAccountRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    @DisplayName("시작하면 카카오로 보내고, state 를 화면이 못 읽는 쿠키로 남긴다")
    void start() throws Exception {
        MockHttpServletResponse response = perform(get("/api/auth/kakao/start"));

        assertThat(response.getStatus()).isEqualTo(302);
        String state = cookie(response, STATE_COOKIE);
        assertThat(state).hasSize(43);
        assertThat(response.getHeader("Location")).isEqualTo("https://kakao.test/authorize?state=" + state);
        assertThat(setCookie(response, STATE_COOKIE))
                .contains("HttpOnly").contains("SameSite=Lax").contains("Path=/api/auth/kakao");
        // 버튼을 누르는 것만으로 세션을 만들지 않음
        assertThat(sessions()).isZero();
    }

    @Test
    @DisplayName("키가 없으면 꺼져 있다고 답하고, 눌러도 카카오로 보내지 않는다")
    void disabled() throws Exception {
        assertThat(perform(get("/api/auth/kakao")).getContentAsString()).isEqualTo("{\"enabled\":true,\"app\":true}");

        when(kakaoClient.isEnabled()).thenReturn(false);
        assertThat(perform(get("/api/auth/kakao")).getContentAsString()).isEqualTo("{\"enabled\":false,\"app\":true}");
        assertThat(location(perform(get("/api/auth/kakao/start")))).isEqualTo(SCREEN + "/login?social=failed&via=kakao");
    }

    @Test
    @DisplayName("state 가 없거나 다르면 카카오에 묻지도 않는다 — 남이 만든 로그인 링크")
    void rejectsForeignState() throws Exception {
        MockHttpServletRequestBuilder noCookie = get("/api/auth/kakao/callback?code=c&state=s");
        MockHttpServletRequestBuilder different = get("/api/auth/kakao/callback?code=c&state=s")
                .cookie(new Cookie(STATE_COOKIE, "other"));
        MockHttpServletRequestBuilder missing = get("/api/auth/kakao/callback?code=c")
                .cookie(new Cookie(STATE_COOKIE, "s"));

        for (MockHttpServletRequestBuilder request : new MockHttpServletRequestBuilder[] {noCookie, different, missing}) {
            assertThat(location(perform(request))).isEqualTo(SCREEN + "/login?social=failed&via=kakao");
        }
        verify(kakaoClient, never()).fetchProfile(any());
    }

    @ParameterizedTest
    @CsvSource({"error=access_denied,cancelled", "error=server_error,failed", "code=,failed", "x=1,failed"})
    @DisplayName("취소와 실패를 나눠 로그인 화면으로 돌려보낸다")
    void cancelledOrFailed(String query, String reason) throws Exception {
        assertThat(location(callback(query))).isEqualTo(SCREEN + "/login?social=" + reason + "&via=kakao");
        verify(kakaoClient, never()).fetchProfile(any());
    }

    @Test
    @DisplayName("카카오가 답하지 않으면 로그인 화면으로 돌려보낸다")
    void kakaoDown() throws Exception {
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.empty());

        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login?social=failed&via=kakao");
    }

    @Test
    @DisplayName("같은 이메일의 기존 계정이면 연결하고 로그인한다. 그 뒤로는 이메일이 바뀌어도 회원번호로 같은 계정")
    void linksExistingAccountThenFindsByKakaoId() throws Exception {
        User user = userRepository.save(new User("minsu@example.com", "hash", "민수"));
        kakaoSays("Minsu@Example.com");

        MockHttpServletResponse first = callback("code=c");
        assertThat(location(first)).isEqualTo(SCREEN + "/login");
        assertThat(me(first)).contains("minsu@example.com");
        assertThat(cookie(first, STATE_COOKIE)).isEmpty();
        assertThat(socialAccountRepository.existsByUserIdAndProvider(user.getId(), SocialProvider.KAKAO)).isTrue();

        kakaoSays(null);
        assertThat(me(callback("code=c"))).contains("minsu@example.com");
        kakaoSays("changed@example.com");
        assertThat(me(callback("code=c"))).contains("minsu@example.com");
        assertThat(userRepository.count()).isEqualTo(1);
        assertThat(socialAccountRepository.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("인증된 이메일이 없으면 같은 주소의 계정이 있어도 들여보내지 않는다")
    void noVerifiedEmail() throws Exception {
        userRepository.save(new User("minsu@example.com", "hash", "민수"));
        kakaoSays(null);

        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login?social=email&via=kakao");
        // DB 는 kím 을 kim 과 같게 봄. 그런 주소로 남의 계정에 연결되지 않게
        kakaoSays("mínsu@example.com");
        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login?social=email&via=kakao");
        assertThat(socialAccountRepository.count()).isZero();
        assertThat(sessions()).isZero();
    }

    @Test
    @DisplayName("이미 다른 카카오 계정과 연결된 계정에는 연결하지 않는다")
    void linkedToAnother() throws Exception {
        User user = userRepository.save(new User("minsu@example.com", "hash", "민수"));
        socialAccountRepository.save(new SocialAccount(user, SocialProvider.KAKAO, "999"));
        kakaoSays("minsu@example.com");

        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login?social=linked&via=kakao");
        assertThat(sessions()).isZero();
    }

    @Test
    @DisplayName("처음 온 사람은 닉네임을 정해야 계정이 생기고, 가입하면 그대로 로그인된다")
    void signUp() throws Exception {
        kakaoSays("new@example.com");
        MockHttpServletResponse back = callback("code=c");
        assertThat(location(back)).isEqualTo(SCREEN + "/signup/kakao");
        assertThat(userRepository.count()).isZero();
        // 닉네임을 정하기 전에는 로그인이 아님
        assertThat(perform(get("/api/users/me").cookie(session(back))).getStatus()).isEqualTo(401);

        // 본문에 이메일을 끼워 넣어도 카카오가 확인한 주소로
        MockHttpServletResponse done = signUp(session(back),
                "{\"nickname\":\"새차주\",\"language\":\"EN\",\"currency\":\"USD\",\"email\":\"victim@example.com\"}");
        assertThat(done.getStatus()).isEqualTo(201);
        assertThat(me(done)).contains("new@example.com").contains("새차주").contains("USD").contains("\"EN\"");

        User user = userRepository.findByEmail("new@example.com").orElseThrow();
        assertThat(user.getPassword()).startsWith("$2");
        // 한 번 쓴 확인으로 다시 가입하지 못함
        assertThat(signUp(session(done), "{\"nickname\":\"또\"}").getStatus()).isEqualTo(401);
        // 다음부터는 바로 들어감
        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login");
    }

    @Test
    @DisplayName("카카오를 거치지 않은 가입 요청은 401 이고, 빈 닉네임은 400 이며 다시 낼 수 있다")
    void signUpNeedsKakao() throws Exception {
        assertThat(perform(post("/api/auth/kakao/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"nickname\":\"몰래\"}")).getStatus()).isEqualTo(401);

        kakaoSays("new@example.com");
        Cookie session = session(callback("code=c"));
        assertThat(signUp(session, "{\"nickname\":\" \"}").getStatus()).isEqualTo(400);
        assertThat(signUp(session, "{\"nickname\":\"차주\"}").getStatus()).isEqualTo(201);
    }

    @Test
    @DisplayName("닉네임을 정하는 사이 같은 주소로 가입이 끝났으면 409")
    void emailTakenMeanwhile() throws Exception {
        kakaoSays("new@example.com");
        Cookie session = session(callback("code=c"));
        userRepository.save(new User("new@example.com", "hash", "먼저"));

        MockHttpServletResponse response = signUp(session, "{\"nickname\":\"차주\"}");
        assertThat(response.getStatus()).isEqualTo(409);
        assertThat(response.getContentAsString()).contains("EMAIL_DUPLICATE");
        assertThat(socialAccountRepository.count()).isZero();
    }

    @Test
    @DisplayName("비밀번호를 재설정하면 카카오 연결과 세션이 끊기고, 주인은 같은 이메일로 다시 연결된다")
    void resetUnlinks() throws Exception {
        User user = userRepository.save(new User("minsu@example.com", passwordEncoder.encode("old"), "민수"));
        kakaoSays("minsu@example.com");
        MockHttpServletResponse before = callback("code=c");
        passwordResetTokenRepository.save(new PasswordResetToken(user, LinkToken.hash("raw"),
                LocalDateTime.now().plusMinutes(10)));

        passwordResetService.confirm(new PasswordResetConfirmRequest("raw", "brand-new-secret-9"));

        assertThat(socialAccountRepository.count()).isZero();
        assertThat(perform(get("/api/users/me").cookie(session(before))).getStatus()).isEqualTo(401);
        assertThat(me(callback("code=c"))).contains("minsu@example.com");
    }

    @Test
    @DisplayName("앱은 로그인 창에서 교환권만 받고, 자기만 아는 값과 함께 내야 로그인된다")
    void appLogin() throws Exception {
        owner("minsu@example.com");
        kakaoSays("minsu@example.com");

        String ticket = ticket("v1");
        // 로그인 창의 쿠키함에는 세션도 연결도 만들지 않음
        assertThat(sessions()).isZero();
        assertThat(socialAccountRepository.count()).isZero();
        assertThat(redeem("login", ticket, "guess", null).getContentAsString()).contains("\"FAILED\"");
        assertThat(redeem("login", ticket, "v1", null).getContentAsString()).contains("\"FAILED\"");
        assertThat(sessions()).isZero();

        MockHttpServletResponse done = redeem("login", ticket("v2"), "v2", null);
        assertThat(done.getContentAsString()).contains("\"LOGGED_IN\"").contains("minsu@example.com");
        assertThat(me(done)).contains("minsu@example.com");

        // 두 번째부터는 이메일이 아니라 연결 표에서 찾음. 그때도 사용자 정보가 실려야 함
        MockHttpServletResponse again = redeem("login", ticket("v3"), "v3", null);
        assertThat(again.getContentAsString()).contains("\"LOGGED_IN\"").contains("minsu@example.com");
    }

    @Test
    @DisplayName("앱으로 처음 온 사람도 닉네임을 정하면 가입되고 그대로 로그인된다")
    void appSignUp() throws Exception {
        kakaoSays("new@example.com");
        MockHttpServletResponse first = redeem("login", ticket("v"), "v", null);
        assertThat(first.getContentAsString()).isEqualTo("{\"outcome\":\"SIGNUP_REQUIRED\",\"user\":null}");

        MockHttpServletResponse done = signUp(session(first), "{\"nickname\":\"새차주\"}");
        assertThat(done.getStatus()).isEqualTo(201);
        assertThat(me(done)).contains("new@example.com").contains("\"passwordSet\":false");
    }

    @Test
    @DisplayName("앱에서 시작했으면 취소·실패도 앱으로 돌려보내고, 모양이 틀린 시작은 카카오로 보내지 않는다")
    void appFailures() throws Exception {
        assertThat(appWindow("v", "error=access_denied")).isEqualTo("odolog://kakao?result=cancelled");
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.empty());
        assertThat(appWindow("v", "code=c")).isEqualTo("odolog://kakao?result=failed");
        assertThat(location(perform(get("/api/auth/kakao/start?app=short")))).isEqualTo("odolog://kakao?result=failed");
        // 남이 만든 state 로는 교환권이 나오지 않음
        assertThat(location(perform(get("/api/auth/kakao/callback?code=c&state=app." + LinkToken.hash("v") + ".x"))))
                .isEqualTo("odolog://kakao?result=failed");

        kakaoSays(null);
        assertThat(redeem("login", ticket("v"), "v", null).getContentAsString()).contains("\"EMAIL_REQUIRED\"");
        when(kakaoClient.isEnabled()).thenReturn(false);
        assertThat(location(perform(get("/api/auth/kakao/start?app=" + LinkToken.hash("v")))))
                .isEqualTo("odolog://kakao?result=failed");
    }

    @Test
    @DisplayName("앱에서 연결하려면 비밀번호를 먼저 확인한 세션이어야 하고, 확인은 한 번만 쓴다")
    void appLink() throws Exception {
        owner("minsu@example.com");
        Cookie session = login("minsu@example.com");
        kakaoSays(null);

        assertThat(redeem("link", ticket("v"), "v", null).getStatus()).isEqualTo(401);
        assertThat(redeem("link", ticket("v"), "v", session).getContentAsString()).contains("\"FAILED\"");
        assertThat(linked(session)).isEqualTo("{\"linked\":false}");

        assertThat(startLink(session, "secret").getStatus()).isEqualTo(200);
        assertThat(redeem("link", ticket("v"), "v", session).getContentAsString()).contains("\"LINKED\"");
        assertThat(linked(session)).isEqualTo("{\"linked\":true}");
        assertThat(redeem("link", ticket("v"), "v", session).getContentAsString()).contains("\"FAILED\"");
    }

    @Test
    @DisplayName("내 정보에서 연결하면 카카오 이메일이 다르거나 없어도 내 계정에 붙고, 그 뒤 카카오로 들어온다")
    void linksFromProfile() throws Exception {
        owner("minsu@example.com");
        Cookie session = login("minsu@example.com");
        assertThat(linked(session)).isEqualTo("{\"linked\":false}");
        kakaoSays(null);

        assertThat(location(linkCallback(startLink(session, "secret"), session))).isEqualTo(SCREEN + "/me?kakao=linked");
        assertThat(linked(session)).isEqualTo("{\"linked\":true}");
        assertThat(userRepository.count()).isEqualTo(1);
        assertThat(me(callback("code=c"))).contains("minsu@example.com");
    }

    @Test
    @DisplayName("비밀번호가 틀리면 카카오로 보내지 않고, 로그인하지 않았으면 연결을 시작할 수 없다")
    void linkNeedsPassword() throws Exception {
        User user = owner("minsu@example.com");
        MockHttpServletResponse wrong = startLink(login("minsu@example.com"), "wrong");
        attemptLimiter.recordSuccess(UserService.PASSWORD_CHECK_KEY_PREFIX + user.getId());

        assertThat(wrong.getStatus()).isEqualTo(401);
        assertThat(wrong.getContentAsString()).contains("WRONG_PASSWORD");
        assertThat(wrong.getHeaders("Set-Cookie")).noneMatch(v -> v.startsWith(STATE_COOKIE));
        assertThat(perform(post("/api/auth/kakao/link").contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"secret\"}")).getStatus()).isEqualTo(401);
    }

    @Test
    @DisplayName("이미 다른 계정의 카카오면 옮겨 붙이지 않고, 내 계정에 다른 카카오가 있으면 바꿔 끼우지 않는다")
    void linkConflicts() throws Exception {
        User other = owner("other@example.com");
        socialAccountRepository.save(new SocialAccount(other, SocialProvider.KAKAO, KAKAO_ID));
        User mine = owner("minsu@example.com");
        Cookie session = login("minsu@example.com");
        kakaoSays("minsu@example.com");
        assertThat(location(linkCallback(startLink(session, "secret"), session))).isEqualTo(SCREEN + "/me?kakao=taken");

        socialAccountRepository.deleteAll();
        socialAccountRepository.save(new SocialAccount(mine, SocialProvider.KAKAO, "999"));
        assertThat(location(linkCallback(startLink(session, "secret"), session))).isEqualTo(SCREEN + "/me?kakao=another");
        assertThat(socialAccountRepository.findByProviderAndProviderUserId(SocialProvider.KAKAO, KAKAO_ID)).isEmpty();
    }

    @Test
    @DisplayName("카카오에 다녀온 사이 비밀번호가 바뀌었으면 연결하지 않는다")
    void linkAfterPasswordChange() throws Exception {
        User user = owner("minsu@example.com");
        Cookie session = login("minsu@example.com");
        MockHttpServletResponse started = startLink(session, "secret");
        jdbcTemplate.update("update users set password = ? where id = ?", passwordEncoder.encode("new"), user.getId());
        kakaoSays("minsu@example.com");

        assertThat(location(linkCallback(started, session))).isEqualTo(SCREEN + "/me?kakao=failed");
        assertThat(socialAccountRepository.count()).isZero();
    }

    @Test
    @DisplayName("연결하러 갔다가 세션이 없어졌으면 로그인이나 새 가입으로 흘러가지 않는다")
    void linkWithoutSession() throws Exception {
        owner("minsu@example.com");
        MockHttpServletResponse started = startLink(login("minsu@example.com"), "secret");
        kakaoSays("minsu@example.com");

        assertThat(location(linkCallback(started, null))).isEqualTo(SCREEN + "/me?kakao=failed");
        assertThat(socialAccountRepository.count()).isZero();
    }

    @Test
    @DisplayName("연결을 시작만 하고 그만뒀으면 다음 카카오 로그인은 평소처럼 로그인이고, 취소는 내 정보로 돌아온다")
    void abandonedLink() throws Exception {
        owner("minsu@example.com");
        Cookie session = login("minsu@example.com");
        String state = cookie(startLink(session, "secret"), STATE_COOKIE);
        assertThat(location(perform(get("/api/auth/kakao/callback?error=access_denied&state=" + state)
                .cookie(session, new Cookie(STATE_COOKIE, state)))))
                .isEqualTo(SCREEN + "/me?kakao=cancelled");

        kakaoSays("new@example.com");
        MockHttpServletResponse response = perform(get("/api/auth/kakao/callback?state=s&code=c")
                .cookie(session, new Cookie(STATE_COOKIE, "s")));
        assertThat(location(response)).isEqualTo(SCREEN + "/signup/kakao");
        assertThat(socialAccountRepository.count()).isZero();
    }

    @Test
    @DisplayName("연결을 끊으면 카카오로 들어온 다른 세션도 끊기고, 비밀번호가 틀리면 그대로다")
    void unlink() throws Exception {
        User user = owner("minsu@example.com");
        Cookie session = login("minsu@example.com");
        kakaoSays("minsu@example.com");
        Cookie byKakao = session(callback("code=c"));

        assertThat(unlink(session, "wrong")).isEqualTo(401);
        assertThat(socialAccountRepository.count()).isEqualTo(1);

        assertThat(unlink(session, "secret")).isEqualTo(204);
        assertThat(socialAccountRepository.existsByUserIdAndProvider(user.getId(), SocialProvider.KAKAO)).isFalse();
        assertThat(perform(get("/api/users/me").cookie(byKakao)).getStatus()).isEqualTo(401);
        assertThat(perform(get("/api/users/me").cookie(session)).getStatus()).isEqualTo(200);
    }

    @Test
    @DisplayName("카카오로만 가입한 계정은 비밀번호가 없다고 답하고, 재설정으로 정하면 있다고 답한다")
    void passwordSet() throws Exception {
        kakaoSays("new@example.com");
        MockHttpServletResponse done = signUp(session(callback("code=c")), "{\"nickname\":\"새차주\"}");
        assertThat(done.getContentAsString()).contains("\"passwordSet\":false");
        assertThat(me(done)).contains("\"passwordSet\":false");

        User user = userRepository.findByEmail("new@example.com").orElseThrow();
        passwordResetTokenRepository.save(new PasswordResetToken(user, LinkToken.hash("raw"),
                LocalDateTime.now().plusMinutes(10)));
        passwordResetService.confirm(new PasswordResetConfirmRequest("raw", "brand-new-secret-9"));

        assertThat(me(callback("code=c"))).contains("\"passwordSet\":true");
    }

    @Test
    @DisplayName("구글도 같은 길: 처음이면 가입 화면으로, 가입하면 구글로 연결되고, 다음부터 바로 로그인된다")
    void googleSignUp() throws Exception {
        googleSays("9001", "new@gmail.com");
        MockHttpServletResponse back = google("code=c", null);
        assertThat(location(back)).isEqualTo(SCREEN + "/signup/google");

        // 구글에서 확인받은 것으로 카카오 가입을 마칠 수 없음
        assertThat(signUp(session(back), "{\"nickname\":\"새차주\"}").getStatus()).isEqualTo(401);
        // 시간대를 못 읽은 기기도 가입됨
        MockHttpServletResponse done = perform(json(post("/api/auth/google/signup").cookie(session(back)),
                "{\"nickname\":\"새차주\",\"language\":\"EN\",\"timeZone\":\"Etc/Unknown\"}"));
        assertThat(done.getStatus()).isEqualTo(201);
        assertThat(done.getContentAsString()).contains("\"timeZone\":\"UTC\"");
        assertThat(socialAccountRepository.findByProviderAndProviderUserId(SocialProvider.GOOGLE, "9001")).isPresent();

        // 두 번째부터는 주소가 없어도 회원번호로
        googleSays("9001", null);
        assertThat(me(google("code=c", null))).contains("new@gmail.com").contains("\"passwordSet\":false");
    }

    @Test
    @DisplayName("한 계정에 카카오와 구글을 함께 붙일 수 있고, 하나를 끊어도 다른 하나는 남는다. 같은 번호여도 곳이 다르면 다른 사람")
    void bothProviders() throws Exception {
        User user = owner("minsu@gmail.com");
        kakaoSays("minsu@gmail.com");
        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login");
        googleSays(KAKAO_ID, null);
        assertThat(location(google("code=c", null))).isEqualTo(SCREEN + "/login?social=email&via=google");

        googleSays(KAKAO_ID, "minsu@gmail.com");
        assertThat(location(google("code=c", null))).isEqualTo(SCREEN + "/login");
        assertThat(socialAccountRepository.count()).isEqualTo(2);

        Cookie session = login("minsu@gmail.com");
        assertThat(unlink(session, "secret")).isEqualTo(204);
        assertThat(linked(session)).isEqualTo("{\"linked\":false}");
        assertThat(perform(get("/api/auth/google/link").cookie(session)).getContentAsString()).isEqualTo("{\"linked\":true}");
        assertThat(socialAccountRepository.existsByUserIdAndProvider(user.getId(), SocialProvider.GOOGLE)).isTrue();
    }

    @Test
    @DisplayName("카카오에서 시작한 state·비밀번호 확인·교환권은 구글에서 쓸 수 없다")
    void providersDoNotMix() throws Exception {
        owner("minsu@example.com");
        Cookie session = login("minsu@example.com");
        googleSays("9001", "new@gmail.com");
        kakaoSays(null);

        // 이름이 다른 쿠키라 구글은 못 봄
        assertThat(location(perform(get("/api/auth/google/callback?code=c&state=s")
                .cookie(new Cookie(STATE_COOKIE, "s"))))).isEqualTo(SCREEN + "/login?social=failed&via=google");
        verify(googleClient, never()).fetchProfile(any());

        // 카카오 연결로 확인한 비밀번호. 쿠키까지 옮겨 와도 구글은 붙지 않음
        String state = cookie(startLink(session, "secret"), STATE_COOKIE);
        assertThat(location(google("code=c&state=" + state, session, state))).isEqualTo(SCREEN + "/me?google=failed");

        // 카카오 교환권
        String ticket = "{\"ticket\":\"" + ticket("v") + "\",\"verifier\":\"v\"}";
        assertThat(perform(json(post("/api/auth/google/app/login"), ticket)).getContentAsString()).contains("\"FAILED\"");
        assertThat(socialAccountRepository.count()).isZero();
    }

    private void googleSays(String id, String email) {
        when(googleClient.fetchProfile("c")).thenReturn(Optional.of(new SocialProfile(SocialProvider.GOOGLE, id, email)));
    }

    private MockHttpServletResponse google(String query, Cookie session) throws Exception {
        return google(query + "&state=s", session, "s");
    }

    private MockHttpServletResponse google(String query, Cookie session, String state) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/auth/google/callback?" + query)
                .cookie(new Cookie("odolog-google-state", state));
        return perform(session == null ? request : request.cookie(session));
    }

    @Test
    @DisplayName("없는 로그인 방법은 없는 주소와 같은 404 이고 쿠키도 만들지 않는다")
    void unknownProvider() throws Exception {
        owner("minsu@example.com");
        Cookie session = login("minsu@example.com");
        String link = "{\"currentPassword\":\"secret\"}";
        String ticket = "{\"ticket\":\"t\",\"verifier\":\"v\"}";

        for (MockHttpServletRequestBuilder request : List.of(
                get("/api/auth/nope"), get("/api/auth/KAKAO"), get("/api/auth/nope/start"),
                get("/api/auth/nope/callback?code=c&state=s"), get("/api/auth/nope/link").cookie(session),
                json(post("/api/auth/nope/link").cookie(session), link),
                json(delete("/api/auth/nope/link").cookie(session), link),
                json(post("/api/auth/nope/signup"), "{\"nickname\":\"차주\"}"),
                json(post("/api/auth/nope/app/login"), ticket),
                json(post("/api/auth/nope/app/link").cookie(session), ticket))) {
            MockHttpServletResponse response = perform(request);
            assertThat(response.getStatus()).isEqualTo(404);
            assertThat(response.getContentAsString()).contains("\"NOT_FOUND\"");
            assertThat(response.getHeaders("Set-Cookie")).noneMatch(value -> value.contains("-state="));
        }
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private int unlink(Cookie session, String password) throws Exception {
        return perform(delete("/api/auth/kakao/link").cookie(session).contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"" + password + "\"}")).getStatus();
    }

    private User owner(String email) {
        return userRepository.save(new User(email, passwordEncoder.encode("secret"), "차주"));
    }

    private Cookie login(String email) throws Exception {
        return session(perform(post("/api/users/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"secret\"}")));
    }

    /** 앱의 로그인 창이 겪는 일. 시작 → 카카오 → 앱으로 돌아온 주소 */
    private String appWindow(String verifier, String query) throws Exception {
        MockHttpServletResponse started = perform(get("/api/auth/kakao/start?app=" + LinkToken.hash(verifier)));
        String state = cookie(started, STATE_COOKIE);
        assertThat(location(started)).endsWith("state=" + state);
        MockHttpServletResponse back = perform(get("/api/auth/kakao/callback?" + query + "&state=" + state)
                .cookie(new Cookie(STATE_COOKIE, state)));
        assertThat(cookie(back, STATE_COOKIE)).isEmpty();
        return location(back);
    }

    private String ticket(String verifier) throws Exception {
        String prefix = "odolog://kakao?ticket=";
        String location = appWindow(verifier, "code=c");
        assertThat(location).startsWith(prefix);
        return location.substring(prefix.length());
    }

    private MockHttpServletResponse redeem(String path, String ticket, String verifier, Cookie session) throws Exception {
        MockHttpServletRequestBuilder request = post("/api/auth/kakao/app/" + path).contentType(MediaType.APPLICATION_JSON)
                .content("{\"ticket\":\"" + ticket + "\",\"verifier\":\"" + verifier + "\"}");
        return perform(session == null ? request : request.cookie(session));
    }

    private MockHttpServletResponse startLink(Cookie session, String password) throws Exception {
        return perform(post("/api/auth/kakao/link").cookie(session).contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"" + password + "\"}"));
    }

    /** 시작한 답의 주소와 쿠키 그대로 돌아온 콜백 */
    private MockHttpServletResponse linkCallback(MockHttpServletResponse started, Cookie session) throws Exception {
        String state = cookie(started, STATE_COOKIE);
        assertThat(started.getContentAsString())
                .isEqualTo("{\"authorizeUrl\":\"https://kakao.test/authorize?state=" + state + "\"}");
        MockHttpServletRequestBuilder request = get("/api/auth/kakao/callback?code=c&state=" + state)
                .cookie(new Cookie(STATE_COOKIE, state));
        return perform(session == null ? request : request.cookie(session));
    }

    private String linked(Cookie session) throws Exception {
        return perform(get("/api/auth/kakao/link").cookie(session)).getContentAsString();
    }

    private void kakaoSays(String email) {
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.of(new SocialProfile(SocialProvider.KAKAO, KAKAO_ID, email)));
    }

    /** 우리 화면에서 시작한 것처럼 state 를 맞춘 콜백 */
    private MockHttpServletResponse callback(String query) throws Exception {
        return perform(get("/api/auth/kakao/callback?state=s&" + query)
                .cookie(new Cookie(STATE_COOKIE, "s")));
    }

    private MockHttpServletResponse signUp(Cookie session, String body) throws Exception {
        return perform(post("/api/auth/kakao/signup").cookie(session)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private MockHttpServletResponse perform(MockHttpServletRequestBuilder request) throws Exception {
        MockHttpServletResponse response = mockMvc.perform(request).andReturn().getResponse();
        response.setCharacterEncoding("UTF-8");
        return response;
    }

    private String me(MockHttpServletResponse loggedIn) throws Exception {
        MockHttpServletResponse response = perform(get("/api/users/me").cookie(session(loggedIn)));
        assertThat(response.getStatus()).isEqualTo(200);
        return response.getContentAsString();
    }

    private static String location(MockHttpServletResponse response) {
        assertThat(response.getStatus()).isEqualTo(302);
        return response.getHeader("Location");
    }

    private static Cookie session(MockHttpServletResponse response) {
        return new Cookie("JSESSIONID", cookie(response, "JSESSIONID"));
    }

    private static String cookie(MockHttpServletResponse response, String name) {
        String header = setCookie(response, name);
        return header.substring(name.length() + 1, header.indexOf(';'));
    }

    private static String setCookie(MockHttpServletResponse response, String name) {
        return response.getHeaders("Set-Cookie").stream()
                .filter(value -> value.startsWith(name + "="))
                .reduce((first, second) -> second)
                .orElseThrow();
    }

    private int sessions() {
        return jdbcTemplate.queryForObject("select count(*) from SPRING_SESSION", Integer.class);
    }
}
