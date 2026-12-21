package com.odolog.app.garage;

import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.response.NextServiceResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.List;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(NextServiceController.class)
class NextServiceControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NextServiceQueryService nextServiceQueryService;

    private MockHttpSession loginSessionOf(Long userId) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, userId);
        return session;
    }

    @Test
    @DisplayName("/next-services 는 이력 있는 종류를 한 번에 돌려준다")
    void calculateAllNextServices() throws Exception {
        when(nextServiceQueryService.calculateAll(1L, "10")).thenReturn(List.of(
                new NextServiceResponse(ServiceType.ENGINE_OIL, 20000, 25000,
                        LocalDate.of(2026, 9, 1), LocalDate.of(2027, 3, 1), true, false, 5000, 6, false, null, null, 5000, 6, null, null, null, -120, -3),
                new NextServiceResponse(ServiceType.TRANSMISSION_FLUID, 15000, 75000,
                        LocalDate.of(2026, 6, 1), LocalDate.of(2030, 6, 1), false, false, 60000, 48, false, null, null, 60000, 48, LocalDate.of(2029, 1, 1), null, null, 50000, null)));

        mockMvc.perform(get("/api/vehicles/10/maintenance-records/next-services")
                        .session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].type").value("ENGINE_OIL"))
                .andExpect(jsonPath("$[1].type").value("TRANSMISSION_FLUID"))
                // 지남 여부는 응답에 포함. 화면이 직접 비교하지 않음
                .andExpect(jsonPath("$[0].overdue").value(true))
                .andExpect(jsonPath("$[1].overdue").value(false))
                .andExpect(jsonPath("$[0].estimatedServiceDate").value(nullValue()))
                .andExpect(jsonPath("$[1].estimatedServiceDate").value("2029-01-01"))
                .andExpect(jsonPath("$[0].remainingKm").value(-120))
                .andExpect(jsonPath("$[0].remainingDays").value(-3))
                .andExpect(jsonPath("$[1].remainingDays").value(nullValue()));
    }
}
