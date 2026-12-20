package com.odolog.app.renewal;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verifyNoInteractions;
import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.renewal.domain.RenewalKind;
import com.odolog.app.renewal.dto.request.RenewalRequest;
import com.odolog.app.renewal.dto.response.RenewalResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(RenewalController.class)
class RenewalControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private RenewalService renewalService;

    private MockHttpSession loginSessionOf(Long userId) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, userId);
        return session;
    }

    @Test
    @DisplayName("목록은 판정을 실은 배열이다")
    void list() throws Exception {
        when(renewalService.findByVehicle(1L, "V10")).thenReturn(List.of(new RenewalResponse(
                "R1", RenewalKind.INSPECTION, null, LocalDate.of(2026, 9, 30), 24, true, false, -1)));

        mockMvc.perform(get("/api/vehicles/V10/renewals").session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].kind").value("INSPECTION"))
                .andExpect(jsonPath("$[0].overdue").value(true))
                .andExpect(jsonPath("$[0].remainingDays").value(-1));
    }

    @Test
    @DisplayName("등록은 201, 종류·마감일이 없으면 400")
    void register() throws Exception {
        when(renewalService.register(eq(1L), eq("V10"), any(RenewalRequest.class))).thenReturn(new RenewalResponse(
                "R1", RenewalKind.TAX, null, LocalDate.of(2027, 6, 30), 12, false, false, 272));

        mockMvc.perform(post("/api/vehicles/V10/renewals").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"kind\":\"TAX\",\"dueDate\":\"2027-06-30\",\"repeatMonths\":12}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("R1"));

        mockMvc.perform(post("/api/vehicles/V10/renewals").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"kind\":\"TAX\",\"repeatMonths\":0}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("했음은 204")
    void complete() throws Exception {
        mockMvc.perform(post("/api/vehicles/V10/renewals/R1/complete").session(loginSessionOf(1L)))
                .andExpect(status().isNoContent());

        verify(renewalService).complete(1L, "V10", "R1", null);
    }

    @Test
    @DisplayName("했음에 화면이 본 마감일을 넘긴다")
    void completeWithSeenDueDate() throws Exception {
        mockMvc.perform(post("/api/vehicles/V10/renewals/R1/complete").param("dueDate", "2027-03-01")
                        .session(loginSessionOf(1L)))
                .andExpect(status().isNoContent());

        verify(renewalService).complete(1L, "V10", "R1", LocalDate.of(2027, 3, 1));
    }

    @Test
    @DisplayName("수정은 판정을 다시 실은 일정을 돌려준다")
    void update() throws Exception {
        when(renewalService.update(eq(1L), eq("V10"), eq("R1"), any(RenewalRequest.class))).thenReturn(
                new RenewalResponse("R1", RenewalKind.TAX, null, LocalDate.of(2027, 6, 30), 6, false, false, 190));

        mockMvc.perform(patch("/api/vehicles/V10/renewals/R1").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"kind\":\"TAX\",\"dueDate\":\"2027-06-30\",\"repeatMonths\":6}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kind").value("TAX"))
                .andExpect(jsonPath("$.remainingDays").value(190));
    }

    @Test
    @DisplayName("종류·마감일이 없거나 반복이 0·121개월·이름에 줄바꿈이면 400")
    void requestValidated() throws Exception {
        for (String body : new String[] {
                "{\"dueDate\":\"2027-01-01\"}",
                "{\"kind\":\"TAX\"}",
                "{\"kind\":\"TAX\",\"dueDate\":\"2027-01-01\",\"repeatMonths\":0}",
                "{\"kind\":\"TAX\",\"dueDate\":\"2027-01-01\",\"repeatMonths\":121}",
                "{\"kind\":\"OTHER\",\"name\":\"a\\nb\",\"dueDate\":\"2027-01-01\"}"}) {
            mockMvc.perform(patch("/api/vehicles/V10/renewals/R1").session(loginSessionOf(1L))
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(renewalService);
    }

    @Test
    @DisplayName("했음은 본 마감일을 쿼리로 넘기고, 옛 앱처럼 안 보내면 null")
    void completePassesSeenDueDate() throws Exception {
        mockMvc.perform(post("/api/vehicles/V10/renewals/R1/complete?dueDate=2026-12-31").session(loginSessionOf(1L)))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/api/vehicles/V10/renewals/R2/complete").session(loginSessionOf(1L)))
                .andExpect(status().isNoContent());

        verify(renewalService).complete(1L, "V10", "R1", LocalDate.of(2026, 12, 31));
        verify(renewalService).complete(eq(1L), eq("V10"), eq("R2"), isNull());
    }

    @Test
    @DisplayName("삭제는 204")
    void delete_() throws Exception {
        mockMvc.perform(delete("/api/vehicles/V10/renewals/R1").session(loginSessionOf(1L)))
                .andExpect(status().isNoContent());
        verify(renewalService).delete(1L, "V10", "R1");
    }

    @Test
    @DisplayName("로그인하지 않으면 401")
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/vehicles/V10/renewals")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/vehicles/V10/renewals/R1/complete")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/vehicles/V10/renewals/R1")).andExpect(status().isUnauthorized());
        verifyNoInteractions(renewalService);
    }
}
