package com.odolog.app.common.auth;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 세션 끊기가 실패해도 던지지 않는다. 부르는 시점엔 비밀번호가 이미 바뀌어 커밋됨 */
@ExtendWith(OutputCaptureExtension.class)
class LoginSessionRegistryFailureTest {

    @SuppressWarnings("unchecked")
    private final FindByIndexNameSessionRepository<Session> sessions = mock(FindByIndexNameSessionRepository.class);
    private final LoginSessionRegistry registry = new LoginSessionRegistry(sessions);

    @Test
    @DisplayName("세션 표 조회가 실패하면 ERROR 로그만 남기고 넘어간다")
    void lookupFailureIsLogged(CapturedOutput output) {
        when(sessions.findByPrincipalName("7")).thenThrow(new IllegalStateException("DB 끊김"));

        assertThatCode(() -> registry.invalidateAll(7L)).doesNotThrowAnyException();
        assertThat(output).contains("사용자 7 의 다른 세션을 끊지 못함");
    }

    @Test
    @DisplayName("지우다 실패해도 던지지 않는다")
    void deleteFailureIsLogged(CapturedOutput output) {
        when(sessions.findByPrincipalName("7")).thenReturn(Map.of("a", mock(Session.class)));
        doThrow(new IllegalStateException("잠금")).when(sessions).deleteById(anyString());

        assertThatCode(() -> registry.invalidateOthers(7L, new MockHttpSession(null, "keep"))).doesNotThrowAnyException();
        assertThat(output).contains("다른 세션을 끊지 못함");
    }

    @Test
    @DisplayName("남길 세션 하나뿐이면 아무것도 지우지 않는다")
    void keepsOnlySession() {
        when(sessions.findByPrincipalName("7")).thenReturn(Map.of("keep", mock(Session.class)));

        registry.invalidateOthers(7L, new MockHttpSession(null, "keep"));

        verify(sessions, never()).deleteById(anyString());
    }
}
