package com.odolog.app.user;

import com.odolog.app.user.KakaoClient.KakaoProfile;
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
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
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
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private KakaoClient kakaoClient;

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
        String state = cookie(response, SocialLoginController.STATE_COOKIE);
        assertThat(state).hasSize(43);
        assertThat(response.getHeader("Location")).isEqualTo("https://kakao.test/authorize?state=" + state);
        assertThat(setCookie(response, SocialLoginController.STATE_COOKIE))
                .contains("HttpOnly").contains("SameSite=Lax").contains("Path=/api/auth/kakao");
        // 버튼을 누르는 것만으로 세션을 만들지 않음
        assertThat(sessions()).isZero();
    }

    @Test
    @DisplayName("키가 없으면 꺼져 있다고 답하고, 눌러도 카카오로 보내지 않는다")
    void disabled() throws Exception {
        assertThat(perform(get("/api/auth/kakao")).getContentAsString()).isEqualTo("{\"enabled\":true}");

        when(kakaoClient.isEnabled()).thenReturn(false);
        assertThat(perform(get("/api/auth/kakao")).getContentAsString()).isEqualTo("{\"enabled\":false}");
        assertThat(location(perform(get("/api/auth/kakao/start")))).isEqualTo(SCREEN + "/login?social=failed");
    }

    @Test
    @DisplayName("state 가 없거나 다르면 카카오에 묻지도 않는다 — 남이 만든 로그인 링크")
    void rejectsForeignState() throws Exception {
        MockHttpServletRequestBuilder noCookie = get("/api/auth/kakao/callback?code=c&state=s");
        MockHttpServletRequestBuilder different = get("/api/auth/kakao/callback?code=c&state=s")
                .cookie(new Cookie(SocialLoginController.STATE_COOKIE, "other"));
        MockHttpServletRequestBuilder missing = get("/api/auth/kakao/callback?code=c")
                .cookie(new Cookie(SocialLoginController.STATE_COOKIE, "s"));

        for (MockHttpServletRequestBuilder request : new MockHttpServletRequestBuilder[] {noCookie, different, missing}) {
            assertThat(location(perform(request))).isEqualTo(SCREEN + "/login?social=failed");
        }
        verify(kakaoClient, never()).fetchProfile(any());
    }

    @ParameterizedTest
    @CsvSource({"error=access_denied,cancelled", "error=server_error,failed", "code=,failed", "x=1,failed"})
    @DisplayName("취소와 실패를 나눠 로그인 화면으로 돌려보낸다")
    void cancelledOrFailed(String query, String reason) throws Exception {
        assertThat(location(callback(query))).isEqualTo(SCREEN + "/login?social=" + reason);
        verify(kakaoClient, never()).fetchProfile(any());
    }

    @Test
    @DisplayName("카카오가 답하지 않으면 로그인 화면으로 돌려보낸다")
    void kakaoDown() throws Exception {
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.empty());

        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login?social=failed");
    }

    @Test
    @DisplayName("같은 이메일의 기존 계정이면 연결하고 로그인한다. 그 뒤로는 이메일이 바뀌어도 회원번호로 같은 계정")
    void linksExistingAccountThenFindsByKakaoId() throws Exception {
        User user = userRepository.save(new User("minsu@example.com", "hash", "민수"));
        kakaoSays("Minsu@Example.com");

        MockHttpServletResponse first = callback("code=c");
        assertThat(location(first)).isEqualTo(SCREEN + "/login");
        assertThat(me(first)).contains("minsu@example.com");
        assertThat(cookie(first, SocialLoginController.STATE_COOKIE)).isEmpty();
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

        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login?social=email");
        // DB 는 kím 을 kim 과 같게 봄. 그런 주소로 남의 계정에 연결되지 않게
        kakaoSays("mínsu@example.com");
        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login?social=email");
        assertThat(socialAccountRepository.count()).isZero();
        assertThat(sessions()).isZero();
    }

    @Test
    @DisplayName("이미 다른 카카오 계정과 연결된 계정에는 연결하지 않는다")
    void linkedToAnother() throws Exception {
        User user = userRepository.save(new User("minsu@example.com", "hash", "민수"));
        socialAccountRepository.save(new SocialAccount(user, SocialProvider.KAKAO, "999"));
        kakaoSays("minsu@example.com");

        assertThat(location(callback("code=c"))).isEqualTo(SCREEN + "/login?social=linked");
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

    private void kakaoSays(String email) {
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.of(new KakaoProfile(KAKAO_ID, email)));
    }

    /** 우리 화면에서 시작한 것처럼 state 를 맞춘 콜백 */
    private MockHttpServletResponse callback(String query) throws Exception {
        return perform(get("/api/auth/kakao/callback?state=s&" + query)
                .cookie(new Cookie(SocialLoginController.STATE_COOKIE, "s")));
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
