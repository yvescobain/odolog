package com.odolog.app.user;

import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.auth.LoginSessionRegistry;
import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import com.odolog.app.user.domain.UnitSystem;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.ChangePasswordRequest;
import com.odolog.app.user.dto.request.LoginRequest;
import com.odolog.app.user.dto.request.UpdateProfileRequest;
import jakarta.servlet.http.HttpSession;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.same;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(UserController.class)
@Import(LoginService.class)
class UserControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private UserService userService;

    // 컨트롤러가 직접 주입받는 컴포넌트. @WebMvcTest 미포함이라 목으로 대체
    @MockitoBean
    private LoginAttemptLimiter attemptLimiter;

    @MockitoBean
    private LoginSessionRegistry sessionRegistry;

    @Test
    @DisplayName("로그인 성공 시 세션에 사용자 id가 저장되고 세션 id가 바뀐다")
    void loginSuccessStoresSessionAndRotatesId() throws Exception {
        User user = new User("test@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(user, "id", 1L);
        when(userService.login(any(), any())).thenReturn(user);
        when(userService.isPasswordCurrent(1L, "encoded")).thenReturn(true);

        LoginRequest request = new LoginRequest("test@odolog.com", "password1234");
        // 로그인 전부터 있던 세션. 고정 공격으로 심어 둔 id 일 수 있음
        MockHttpSession before = new MockHttpSession();
        String beforeId = before.getId();

        var result = mockMvc.perform(post("/api/users/login")
                        .session(before)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andReturn();

        // 숫자 id 미포함(규칙 9-1)
        assertThat(result.getResponse().getContentAsString()).doesNotContain("\"id\"");

        HttpSession session = result.getRequest().getSession(false);
        assertThat(session).isNotNull();
        assertThat(session.getAttribute(SessionConst.LOGIN_USER_ID)).isEqualTo(1L);
        assertThat(session.getId()).isNotEqualTo(beforeId);
        // 비밀번호 변경 시 종료 대상 목록에 등록
        verify(sessionRegistry).register(eq(1L), same(session));
        // 성공한 로그인은 IP 한도를 깎지 않음
        verify(attemptLimiter).refund("login-ip:127.0.0.1");
    }

    @Test
    @DisplayName("맞춰 보는 동안 비밀번호가 바뀌었으면 저장한 세션을 버리고 401")
    void loginDiscardsSessionWhenPasswordChangedMeanwhile() throws Exception {
        User user = new User("test@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(user, "id", 1L);
        when(userService.login(any(), any())).thenReturn(user);
        // 재설정·탈퇴가 그 사이 커밋됨
        when(userService.isPasswordCurrent(1L, "encoded")).thenReturn(false);

        var result = mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("test@odolog.com", "password1234"))))
                .andExpect(status().isUnauthorized())
                .andReturn();

        assertThat(result.getRequest().getSession(false)).isNull();
        verify(attemptLimiter, never()).refund(any());
    }

    @Test
    @DisplayName("계정 쪽 잠금으로 거절된 로그인은 IP 집계에서 되돌린다 — 비밀번호를 맞춰 보지도 않은 시도")
    void loginRefundsIpWhenAccountLocked() throws Exception {
        when(userService.login(any(), any()))
                .thenThrow(new TooManyRequestsException(ErrorCode.TOO_MANY_LOGIN_ATTEMPTS, "로그인 시도가 너무 많습니다. 10분 후 다시 시도해 주세요.", 10));

        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("test@odolog.com", "password1234"))))
                .andExpect(status().isTooManyRequests());

        verify(attemptLimiter).refund("login-ip:127.0.0.1");
    }

    @Test
    @DisplayName("로그인은 IP 단위로도 센다")
    void loginCountsPerIp() throws Exception {
        when(userService.login(any(), any()))
                .thenThrow(new AuthenticationFailedException(ErrorCode.LOGIN_FAILED, "이메일 또는 비밀번호가 올바르지 않습니다."));

        mockMvc.perform(post("/api/users/login")
                        .with(request -> {
                            request.setRemoteAddr("203.0.113.7");
                            return request;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("test@odolog.com", "wrong"))))
                .andExpect(status().isUnauthorized());

        verify(attemptLimiter).acquireShared(eq("login-ip:203.0.113.7"), eq(ErrorCode.TOO_MANY_LOGIN_ATTEMPTS), any());
        // 실패는 IP 집계에 남김
        verify(attemptLimiter, never()).refund(any());
    }

    @Test
    @DisplayName("로그인 실패(이메일/비밀번호 불일치)면 401")
    void loginFailure() throws Exception {
        when(userService.login(any(), any()))
                .thenThrow(new AuthenticationFailedException(ErrorCode.LOGIN_FAILED, "이메일 또는 비밀번호가 올바르지 않습니다."));

        LoginRequest request = new LoginRequest("test@odolog.com", "wrongpassword");

        mockMvc.perform(post("/api/users/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("악센트·전각 문자가 섞인 이메일은 서비스에 닿기 전에 400 — 시도 횟수 우회 차단")
    void loginRejectsNonAsciiEmail() throws Exception {
        // DB(unicode_ci)는 kím@x.com 을 kim@x.com 과 같게 봐서, 받으면 철자마다 따로 10번씩 대입 가능
        for (String email : new String[]{"kím@odolog.com", "ｋim@odolog.com"}) {
            mockMvc.perform(post("/api/users/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new LoginRequest(email, "password1234"))))
                    .andExpect(status().isBadRequest());
        }

        verify(userService, never()).login(any(), any());
    }

    @Test
    @DisplayName("로그인하지 않고 /me 를 조회하면 401")
    void meWithoutLogin() throws Exception {
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("로그인한 상태로 /me 를 조회하면 200과 내 정보를 반환한다")
    void meWithLogin() throws Exception {
        User user = new User("test@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(user, "id", 1L);
        when(userService.findById(1L)).thenReturn(user);

        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);

        mockMvc.perform(get("/api/users/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nickname").value("닉네임"));
    }

    @Test
    @DisplayName("닉네임을 빈 문자열로 수정하려 하면 400")
    void updateProfileBlankNickname() throws Exception {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);

        mockMvc.perform(patch("/api/users/me")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nickname\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.field").value("nickname"));
    }

    @Test
    @DisplayName("없는 단위 체계는 서비스에 닿기 전에 400")
    void updateProfileUnknownUnitSystem() throws Exception {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);

        mockMvc.perform(patch("/api/users/me")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"unitSystem\":\"MPH\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("unitSystem: 값의 형식이 올바르지 않습니다."))
                .andExpect(jsonPath("$.code").value("MALFORMED_BODY"))
                .andExpect(jsonPath("$.field").value("unitSystem"));

        verify(userService, never()).updateProfile(any(), any());
    }

    @Test
    @DisplayName("비밀번호 변경에 성공하면 204이고 본문이 없다")
    void changePasswordSuccess() throws Exception {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);

        mockMvc.perform(patch("/api/users/me/password")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new ChangePasswordRequest("oldpassword", "newpassword1234"))))
                .andExpect(status().isNoContent());

        // 다른 기기 세션만 종료, 현재 세션 유지
        verify(sessionRegistry).invalidateOthers(eq(1L), same(session));
    }

    @Test
    @DisplayName("로그인하지 않고 비밀번호를 바꾸려 하면 401")
    void changePasswordWithoutLogin() throws Exception {
        mockMvc.perform(patch("/api/users/me/password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new ChangePasswordRequest("oldpassword", "newpassword1234"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("현재 비밀번호가 틀리면 401")
    void changePasswordWrongCurrent() throws Exception {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);

        doThrow(new AuthenticationFailedException(ErrorCode.WRONG_PASSWORD, "현재 비밀번호가 올바르지 않습니다."))
                .when(userService).changePassword(any(), any());

        mockMvc.perform(patch("/api/users/me/password")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new ChangePasswordRequest("wrongpassword", "newpassword1234"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("새 비밀번호가 8자 미만이면 400 — 가입 때와 같은 제한")
    void changePasswordTooShort() throws Exception {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);

        mockMvc.perform(patch("/api/users/me/password")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new ChangePasswordRequest("oldpassword", "short"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("비밀번호 변경도 72바이트를 넘으면 400을 반환한다")
    void changePasswordRejectsPasswordOverByteLimit() throws Exception {
        // 변경에도 가입과 같은 제한
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);

        ChangePasswordRequest request = new ChangePasswordRequest("current1234", "a".repeat(73));

        mockMvc.perform(patch("/api/users/me/password")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("설정 저장은 세션 사용자의 것을 바꾸고 바뀐 내 정보를 돌려준다 — 사용자 id 는 싣지 않는다")
    void updateProfileReturnsUpdatedUser() throws Exception {
        User user = new User("test@odolog.com", "encoded", "새 닉네임");
        ReflectionTestUtils.setField(user, "id", 1L);
        when(userService.updateProfile(eq(1L), any(UpdateProfileRequest.class))).thenReturn(user);

        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);

        mockMvc.perform(patch("/api/users/me")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nickname\":\"새 닉네임\",\"unitSystem\":\"MPG_US\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nickname").value("새 닉네임"))
                .andExpect(jsonPath("$.id").doesNotExist());

        ArgumentCaptor<UpdateProfileRequest> request = ArgumentCaptor.forClass(UpdateProfileRequest.class);
        verify(userService).updateProfile(eq(1L), request.capture());
        assertThat(request.getValue().unitSystem()).isEqualTo(UnitSystem.MPG_US);
        assertThat(request.getValue().language()).isNull();
    }

    @Test
    @DisplayName("로그인하지 않고 설정을 바꾸면 401 — 서비스에 닿지 않는다")
    void updateProfileWithoutLogin() throws Exception {
        mockMvc.perform(patch("/api/users/me")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nickname\":\"x\"}"))
                .andExpect(status().isUnauthorized());
        verify(userService, never()).updateProfile(any(), any());
    }

    @Test
    @DisplayName("로그아웃은 세션이 없어도 204 이고 세션을 새로 만들지 않는다. 있으면 무효로 만든다")
    void logout() throws Exception {
        var noSession = mockMvc.perform(post("/api/users/logout"))
                .andExpect(status().isNoContent())
                .andReturn();
        org.assertj.core.api.Assertions.assertThat(noSession.getRequest().getSession(false)).isNull();

        MockHttpSession session = new MockHttpSession();
        session.setAttribute(com.odolog.app.common.auth.SessionConst.LOGIN_USER_ID, 1L);
        mockMvc.perform(post("/api/users/logout").session(session)).andExpect(status().isNoContent());
        org.assertj.core.api.Assertions.assertThat(session.isInvalid()).isTrue();
    }
}
