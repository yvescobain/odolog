package com.odolog.app.user;

import tools.jackson.databind.ObjectMapper;
import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.auth.MailRequestLimiter;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import com.odolog.app.user.dto.request.PasswordResetConfirmRequest;
import com.odolog.app.user.dto.request.PasswordResetRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PasswordResetController.class)
class PasswordResetControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private PasswordResetService passwordResetService;

    @MockitoBean
    private LoginAttemptLimiter attemptLimiter;

    @MockitoBean
    private MailRequestLimiter mailRequestLimiter;

    private org.springframework.test.web.servlet.ResultActions request(Object body, boolean isPatch) throws Exception {
        var builder = isPatch ? patch("/api/users/password-reset") : post("/api/users/password-reset");

        return mockMvc.perform(builder
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    @Test
    @DisplayName("재설정 요청은 로그인 없이 204")
    void requestReturnsNoContent() throws Exception {
        request(new PasswordResetRequest("me@odolog.com"), false)
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("가입되지 않은 주소여도 똑같이 204")
    void requestHidesWhetherAccountExists() throws Exception {
        // 가입 여부와 무관한 같은 응답
        request(new PasswordResetRequest("nobody@odolog.com"), false)
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("이메일 형식이 아니면 400")
    void requestRejectsMalformedEmail() throws Exception {
        request(new PasswordResetRequest("이메일아님"), false)
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("같은 주소로 너무 자주 요청하면 429 — 주소 쪽 잠금으로 거절된 시도는 IP 집계에서 되돌린다")
    void requestIsRateLimited() throws Exception {
        // 메일 폭주 방지. 로그인 리미터 공용
        doThrow(new TooManyRequestsException(ErrorCode.TOO_MANY_RESET_REQUESTS, "로그인 시도가 너무 많습니다. 10분 후 다시 시도해 주세요.", 10))
                .when(passwordResetService).request(anyString(), anyString());

        request(new PasswordResetRequest("me@odolog.com"), false)
                .andExpect(status().isTooManyRequests());

        // 남이 그 주소를 잠근 동안 다시 누른 횟수로 자기 IP 까지 잠기지 않게
        verify(attemptLimiter).refund("password-reset-ip:127.0.0.1");
    }

    @Test
    @DisplayName("토큰으로 비밀번호를 바꾸면 204")
    void confirmReturnsNoContent() throws Exception {
        request(new PasswordResetConfirmRequest("token", "new-password-1234"), true)
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("만료·사용된 토큰이면 401")
    void confirmRejectsDeadToken() throws Exception {
        doThrow(new AuthenticationFailedException(ErrorCode.RESET_LINK_INVALID, "링크가 만료되었거나 이미 사용되었습니다. 다시 요청해 주세요."))
                .when(passwordResetService).confirm(any());

        request(new PasswordResetConfirmRequest("token", "new-password-1234"), true)
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("새 비밀번호가 8자 미만이면 400")
    void confirmRejectsShortPassword() throws Exception {
        request(new PasswordResetConfirmRequest("token", "short"), true)
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("새 비밀번호도 72바이트를 넘으면 400")
    void confirmRejectsPasswordOverByteLimit() throws Exception {
        // 새 비밀번호 제한은 가입·변경과 동일
        request(new PasswordResetConfirmRequest("token", "가".repeat(25)), true)
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("한 IP 에서 주소를 바꿔 가며 쏟아내면 429 — 서비스까지 가지 않는다")
    void requestIsRateLimitedPerIp() throws Exception {
        doThrow(new TooManyRequestsException(ErrorCode.TOO_MANY_RESET_REQUESTS, "많음.", 10))
                .when(attemptLimiter).acquire(startsWith("password-reset-ip:"), any(), anyString());

        request(new PasswordResetRequest("someone@odolog.com"), false)
                .andExpect(status().isTooManyRequests());
        verify(passwordResetService, never()).request(anyString(), anyString());
    }

    @Test
    @DisplayName("1분 안에 다시 요청하면 429 와 코드. 메일도 안 나가고 IP 횟수도 되돌린다")
    void resendWaitIs429() throws Exception {
        org.mockito.Mockito.doThrow(new com.odolog.app.common.exception.type.TooManyRequestsException(
                        com.odolog.app.common.exception.ErrorCode.MAIL_RESEND_WAIT, "방금 메일을 요청했습니다.", 1))
                .when(mailRequestLimiter).acquire("password-reset", "a@example.com", "127.0.0.1");

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/users/password-reset")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"a@example.com\"}"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isTooManyRequests())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code").value("MAIL_RESEND_WAIT"));

        org.mockito.Mockito.verifyNoInteractions(passwordResetService);
        org.mockito.Mockito.verify(attemptLimiter).refund("password-reset-ip:127.0.0.1");
    }
}
