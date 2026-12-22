package com.odolog.app.user;

import tools.jackson.databind.ObjectMapper;
import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.auth.MailRequestLimiter;
import com.odolog.app.common.auth.LoginSessionRegistry;
import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.AuthenticationFailedException;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.SignUpRequest;
import com.odolog.app.user.dto.request.SignUpVerificationRequest;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SignUpController.class)
@Import(LoginService.class)
class SignUpControllerTest {

    private static final String TOKEN = "a".repeat(43);

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private SignUpService signUpService;

    // LoginService 가 주입받는 것. 가입 완료는 세션 시작에만 씀
    @MockitoBean
    private UserService userService;

    @MockitoBean
    private LoginAttemptLimiter attemptLimiter;

    @MockitoBean
    private MailRequestLimiter mailRequestLimiter;

    @MockitoBean
    private LoginSessionRegistry sessionRegistry;

    // 링크 요청

    @Test
    @DisplayName("링크 요청은 가입 여부와 무관하게 204 이고 본문이 없다")
    void requestVerificationReturnsNoContent() throws Exception {
        mockMvc.perform(post("/api/users/signup-verification")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new SignUpVerificationRequest("new@odolog.com", Language.EN))))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        verify(signUpService).request("new@odolog.com", Language.EN, "127.0.0.1");
        // 용도 접두사가 빠지면 다른 용도의 키와 섞임(규칙 15)
        verify(attemptLimiter).acquire(eq("signup-ip:127.0.0.1"), eq(ErrorCode.TOO_MANY_SIGNUP_ATTEMPTS), any());
    }

    @Test
    @DisplayName("IP 한도를 넘으면 429 — 주소를 바꿔 가며 보내는 대량 요청 차단")
    void requestVerificationTooManyFromIp() throws Exception {
        doThrow(new TooManyRequestsException(ErrorCode.TOO_MANY_SIGNUP_ATTEMPTS, "회원가입 요청이 너무 많습니다. 10분 후 다시 시도해 주세요.", 10))
                .when(attemptLimiter).acquire(any(), any(), any());

        mockMvc.perform(post("/api/users/signup-verification")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new SignUpVerificationRequest("new@odolog.com", null))))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_SIGNUP_ATTEMPTS"))
                .andExpect(jsonPath("$.retryAfterMinutes").value(10));

        verify(signUpService, never()).request(any(), any(), any());
    }

    @Test
    @DisplayName("주소 쪽 잠금으로 거절된 요청은 IP 집계에서 되돌린다")
    void requestVerificationRefundsIpWhenAddressLocked() throws Exception {
        doThrow(new TooManyRequestsException(ErrorCode.TOO_MANY_SIGNUP_ATTEMPTS, "잠김", 10))
                .when(signUpService).request(any(), any(), any());

        mockMvc.perform(post("/api/users/signup-verification")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new SignUpVerificationRequest("new@odolog.com", null))))
                .andExpect(status().isTooManyRequests());

        verify(attemptLimiter).refund("signup-ip:127.0.0.1");
    }

    @Test
    @DisplayName("악센트가 섞인 이메일은 서비스에 닿기 전에 400 — DB 가 같은 주소로 보는 철자")
    void requestVerificationRejectsNonAsciiEmail() throws Exception {
        mockMvc.perform(post("/api/users/signup-verification")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new SignUpVerificationRequest("kím@odolog.com", null))))
                .andExpect(status().isBadRequest());

        verify(signUpService, never()).request(any(), any(), any());
    }

    // 가입 완료

    @Test
    @DisplayName("가입 완료는 201 과 사용자 정보를 주고 그대로 로그인된다 — 세션 id 도 바뀐다")
    void completeStartsSession() throws Exception {
        User user = new User("new@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(user, "id", 1L);
        when(signUpService.complete(any())).thenReturn(user);

        MockHttpSession before = new MockHttpSession();
        String beforeId = before.getId();

        MvcResult result = mockMvc.perform(post("/api/users")
                        .session(before)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request("password1234", "닉네임"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("new@odolog.com"))
                .andExpect(jsonPath("$.nickname").value("닉네임"))
                .andReturn();

        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
        assertThat(session.getAttribute(SessionConst.LOGIN_USER_ID)).isEqualTo(1L);
        assertThat(session.getId()).isNotEqualTo(beforeId);
        verify(sessionRegistry).register(eq(1L), any());
    }

    @Test
    @DisplayName("만료·사용된 링크면 401 SIGNUP_LINK_INVALID 이고 세션을 만들지 않는다")
    void completeInvalidLink() throws Exception {
        when(signUpService.complete(any())).thenThrow(new AuthenticationFailedException(
                ErrorCode.SIGNUP_LINK_INVALID, "가입 링크가 만료되었거나 이미 사용되었습니다."));

        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request("password1234", "닉네임"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("SIGNUP_LINK_INVALID"));

        verify(sessionRegistry, never()).register(any(), any());
    }

    @Test
    @DisplayName("두 링크로 동시에 가입을 마쳐 DB 유니크 제약에 막히면 500 이 아니라 409")
    void completeLosesRaceToUniqueConstraint() throws Exception {
        ConstraintViolationException unique = new ConstraintViolationException(
                "Duplicate entry", new SQLException("duplicate"),
                ConstraintViolationException.ConstraintKind.UNIQUE, "uk_users_email");
        when(signUpService.complete(any()))
                .thenThrow(new DataIntegrityViolationException("could not execute statement", unique));

        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request("password1234", "닉네임"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_DUPLICATE"));
    }

    @Test
    @DisplayName("가입 비밀번호가 72바이트를 넘으면 400, 정확히 72바이트면 통과")
    void completePasswordByteLimit() throws Exception {
        User user = new User("new@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(user, "id", 1L);
        when(signUpService.complete(any())).thenReturn(user);

        // BCrypt 72바이트 상한. 글자 수 제한으로는 한글 25자를 막지 못함
        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request("가".repeat(25), "닉네임"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("72바이트")));

        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request("가".repeat(24), "닉네임"))))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("줄바꿈·글자 방향 뒤집기·줄 구분자가 든 닉네임은 400 — 수정과 같은 규칙")
    void completeRejectsControlNickname() throws Exception {
        for (String nickname : new String[]{"첫줄\n둘째줄", "ab\u202Ecd", "ab\u2028cd", "ab\u0085cd"}) {
            mockMvc.perform(post("/api/users")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(request("password1234", nickname))))
                    .andExpect(status().isBadRequest());
        }
        verify(signUpService, never()).complete(any());
    }

    @Test
    @DisplayName("합성 이모지 닉네임은 통과한다 — 가족(ZWJ)·잉글랜드 깃발(태그 문자)")
    void completeAcceptsComposedEmojiNickname() throws Exception {
        User user = new User("new@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(user, "id", 1L);
        when(signUpService.complete(any())).thenReturn(user);

        String england = "\uD83C\uDFF4\uDB40\uDC67\uDB40\uDC62\uDB40\uDC65\uDB40\uDC6E\uDB40\uDC67\uDB40\uDC7F";
        for (String nickname : new String[]{"👨\u200D👩\u200D👧", england}) {
            mockMvc.perform(post("/api/users")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(request("password1234", nickname))))
                    .andExpect(status().isCreated());
        }
    }

    @Test
    @DisplayName("아주 긴 닉네임도 500 이 아니라 400 — 정규식이 글자마다 재귀하면 스택이 넘침")
    void completeRejectsHugeNicknameWithoutStackOverflow() throws Exception {
        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request("password1234", "x".repeat(200_000)))))
                .andExpect(status().isBadRequest());
        verify(signUpService, never()).complete(any());
    }

    @Test
    @DisplayName("짝 없는 서로게이트가 든 닉네임은 400 — 저장하면 '?' 로 바뀌어 응답과 다음 조회가 달라짐")
    void completeRejectsLoneSurrogateNickname() throws Exception {
        // JSON 이스케이프로만 보낼 수 있음. 문자열을 UTF-8 로 바꾸는 순간 '?' 가 되므로 본문을 직접 적음
        String body = "{\"token\":\"" + TOKEN + "\",\"password\":\"password1234\",\"nickname\":\"\\uD800abc\"}";

        mockMvc.perform(post("/api/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest());
        verify(signUpService, never()).complete(any());
    }

    private static SignUpRequest request(String password, String nickname) {
        return new SignUpRequest(TOKEN, password, nickname, null, null, null, null);
    }

    @Test
    @DisplayName("1분 안에 다시 요청하면 429 와 코드. 메일도 안 나가고 IP 횟수도 되돌린다")
    void resendWaitIs429() throws Exception {
        org.mockito.Mockito.doThrow(new com.odolog.app.common.exception.type.TooManyRequestsException(
                        com.odolog.app.common.exception.ErrorCode.MAIL_RESEND_WAIT, "방금 메일을 요청했습니다.", 1))
                .when(mailRequestLimiter).acquire("signup", "a@example.com", "127.0.0.1");

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/users/signup-verification")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"a@example.com\",\"language\":\"KO\"}"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isTooManyRequests())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code").value("MAIL_RESEND_WAIT"));

        org.mockito.Mockito.verifyNoInteractions(signUpService);
        org.mockito.Mockito.verify(attemptLimiter).refund("signup-ip:127.0.0.1");
    }
}
