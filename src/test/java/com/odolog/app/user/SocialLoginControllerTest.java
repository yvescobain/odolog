package com.odolog.app.user;

import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.auth.LoginSessionRegistry;
import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.user.SocialLoginService.Outcome;
import com.odolog.app.user.SocialLoginService.Result;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.SocialLinkRequest;
import com.odolog.app.user.dto.request.SocialSignUpRequest;
import com.odolog.app.user.domain.SocialProvider;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 실제 서버로 만들기 어려운 순간들. 평소 흐름은 SocialLoginFlowTest */
class SocialLoginControllerTest {

    private static final Instant NOW = Instant.parse("2026-12-25T00:00:00Z");
    private static final SocialProfile PROFILE = new SocialProfile(SocialProvider.KAKAO, "1", "a@odolog.com");

    private final KakaoClient kakaoClient = mock(KakaoClient.class);
    private final SocialLoginService service = mock(SocialLoginService.class);
    private final LoginService loginService = mock(LoginService.class);
    private final SocialLoginController controller = new SocialLoginController(
            new SocialClients(kakaoClient, mock(GoogleClient.class)), service, loginService,
            mock(UserService.class), new LoginAttemptLimiter(1), mock(LoginSessionRegistry.class),
            new SocialAppTickets(), "https://odolog.dev", true, Clock.fixed(NOW, ZoneOffset.UTC));

    private String callback() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie("odolog-kakao-state", "s"));
        return controller.callback("kakao", "c", "s", null, request)
                .getHeaders().getFirst("Location");
    }

    @Test
    @DisplayName("세션을 만드는 사이 탈퇴·재설정으로 연결이 끊겼으면 그 세션을 버린다")
    void dropsSessionWhenUnlinkedMeanwhile() {
        User user = new User("a@odolog.com", "hash", "차주");
        ReflectionTestUtils.setField(user, "id", 7L);
        MockHttpSession session = new MockHttpSession();
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.of(PROFILE));
        when(service.findOrLink(PROFILE)).thenReturn(new Result(Outcome.LOGGED_IN, user));
        when(loginService.startSession(any(), any())).thenReturn(session);
        when(service.isLinked(7L, PROFILE)).thenReturn(false);

        assertThat(callback()).isEqualTo("https://odolog.dev/login?social=failed&via=kakao");
        assertThat(session.isInvalid()).isTrue();
    }

    @Test
    @DisplayName("두 탭이 동시에 연결해 유니크 제약에 걸리면 500 이 아니라 다시 누르라고 돌려보낸다")
    void concurrentLink() {
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.of(PROFILE));
        when(service.findOrLink(PROFILE)).thenThrow(new DataIntegrityViolationException("dup"));

        assertThat(callback()).isEqualTo("https://odolog.dev/login?social=failed&via=kakao");
    }

    @Test
    @DisplayName("한 곳에서 한도를 넘기면 카카오를 부르지 않는다")
    void limitsPerIp() {
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.empty());

        // 한도 1 의 공유 키는 다섯 배
        for (int i = 0; i < 5; i++) {
            assertThat(callback()).endsWith("social=failed&via=kakao");
        }
        assertThat(callback()).endsWith("social=busy&via=kakao");
        verify(kakaoClient, times(5)).fetchProfile("c");
    }

    @Test
    @DisplayName("카카오 확인은 10분이 지나면 가입에 쓸 수 없다")
    void pendingExpires() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.getSession().setAttribute(SocialLoginController.PENDING_PROVIDER, "KAKAO");
        request.getSession().setAttribute(SocialLoginController.PENDING_ID, "1");
        request.getSession().setAttribute(SocialLoginController.PENDING_EMAIL, "a@odolog.com");
        request.getSession().setAttribute(SocialLoginController.PENDING_EXPIRES_AT, NOW.toEpochMilli());

        assertThatThrownBy(() -> controller.signUp("kakao",
                new SocialSignUpRequest("차주", null, null, null, null, null, null), request))
                .isInstanceOfSatisfying(AuthenticationFailedException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.SIGNUP_LINK_INVALID));
        verifyNoInteractions(service);
    }

    @Test
    @DisplayName("비밀번호를 확인한 연결도 10분이 지나면 쓸 수 없다")
    void linkExpires() {
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.of(PROFILE));
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.getSession().setAttribute(SessionConst.LOGIN_USER_ID, 7L);
        request.setCookies(new Cookie("odolog-kakao-state", "link.s"));
        request.getSession().setAttribute(SocialLoginController.LINK_PROVIDER, "KAKAO");
        request.getSession().setAttribute(SocialLoginController.LINK_STATE, "link.s");
        request.getSession().setAttribute(SocialLoginController.LINK_PASSWORD, "f");
        request.getSession().setAttribute(SocialLoginController.LINK_EXPIRES_AT, NOW.toEpochMilli());

        assertThat(controller.callback("kakao", "c", "link.s", null, request).getHeaders().getFirst("Location"))
                .isEqualTo("https://odolog.dev/me?kakao=failed");
        verifyNoInteractions(service);
    }

    @Test
    @DisplayName("다른 곳에서 확인받은 세션으로는 가입할 수 없다")
    void pendingOfAnotherProvider() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.getSession().setAttribute(SocialLoginController.PENDING_PROVIDER, "GOOGLE");
        request.getSession().setAttribute(SocialLoginController.PENDING_ID, "1");
        request.getSession().setAttribute(SocialLoginController.PENDING_EMAIL, "a@odolog.com");
        request.getSession().setAttribute(SocialLoginController.PENDING_EXPIRES_AT, NOW.toEpochMilli() + 60_000);

        assertThatThrownBy(() -> controller.signUp("kakao",
                new SocialSignUpRequest("차주", null, null, null, null, null, null), request))
                .isInstanceOf(AuthenticationFailedException.class);
        verifyNoInteractions(service);
    }

    @Test
    @DisplayName("다른 곳을 연결하려고 확인한 비밀번호로는 연결되지 않는다")
    void linkOfAnotherProvider() {
        when(kakaoClient.fetchProfile("c")).thenReturn(Optional.of(PROFILE));
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie("odolog-kakao-state", "link.s"));
        request.getSession().setAttribute(SessionConst.LOGIN_USER_ID, 7L);
        request.getSession().setAttribute(SocialLoginController.LINK_PROVIDER, "GOOGLE");
        request.getSession().setAttribute(SocialLoginController.LINK_STATE, "link.s");
        request.getSession().setAttribute(SocialLoginController.LINK_PASSWORD, "f");
        request.getSession().setAttribute(SocialLoginController.LINK_EXPIRES_AT, NOW.toEpochMilli() + 60_000);

        assertThat(controller.callback("kakao", "c", "link.s", null, request).getHeaders().getFirst("Location"))
                .isEqualTo("https://odolog.dev/me?kakao=failed");
        verifyNoInteractions(service);
    }

    @Test
    @DisplayName("키가 없으면 연결은 404")
    void linkDisabled() {
        assertThatThrownBy(() -> controller.startLink(7L, "kakao", new SocialLinkRequest("p"), new MockHttpServletRequest()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("운영(https)에서는 state 쿠키에 Secure 가 붙는다")
    void secureCookie() {
        when(kakaoClient.isEnabled()).thenReturn(true);
        when(kakaoClient.authorizeUri(any())).thenReturn(java.net.URI.create("https://kakao.test"));

        assertThat(controller.start("kakao", null).getHeaders().getFirst("Set-Cookie")).contains("Secure");
    }
}
