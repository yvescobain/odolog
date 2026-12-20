package com.odolog.app.reminder;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 수신 거부는 로그인 없이, 토큰을 본문으로 */
@WebMvcTest(ReminderController.class)
class ReminderControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ReminderService reminderService;

    @Test
    @DisplayName("로그인 없이 토큰을 넘기고 204 에 본문이 없다")
    void unsubscribeWithoutLogin() throws Exception {
        mockMvc.perform(post("/api/reminders/unsubscribe")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"abc\"}"))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        verify(reminderService).unsubscribe("abc");
    }

    @Test
    @DisplayName("토큰이 없거나 비었거나 100자를 넘으면 400 token, 서비스에 닿지 않는다")
    void tokenValidated() throws Exception {
        for (String body : new String[] {"{}", "{\"token\":\"\"}", "{\"token\":\"" + "x".repeat(101) + "\"}"}) {
            mockMvc.perform(post("/api/reminders/unsubscribe")
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.field").value("token"));
        }
        verifyNoInteractions(reminderService);
    }

    @Test
    @DisplayName("GET 으로 열면 405 — 메일 앱의 링크 미리보기가 알림을 끄지 않게")
    void getIsNotAllowed() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .get("/api/reminders/unsubscribe").param("token", "abc"))
                .andExpect(status().isMethodNotAllowed());
        verifyNoInteractions(reminderService);
    }
}
