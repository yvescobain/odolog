package com.odolog.app.summary;

import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.summary.dto.response.AnnualReportResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AnnualReportController.class)
class AnnualReportControllerTest {

    private static final String URL = "/api/vehicles/V10/reports/annual";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AnnualReportService annualReportService;

    @Test
    @DisplayName("200 과 리포트. 날짜는 문자열, km당 비용은 숫자")
    void success() throws Exception {
        when(annualReportService.report(1L, "V10", 2026)).thenReturn(response(
                new AnnualReportResponse.Distance(12_000, LocalDate.of(2025, 12, 20), LocalDate.of(2026, 11, 30),
                        new BigDecimal("83.33"))));

        mockMvc.perform(get(URL).param("year", "2026").session(login()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.vehicle.plateNumber").value("12가3456"))
                .andExpect(jsonPath("$.totalCost").value(1_000_000))
                .andExpect(jsonPath("$.years[1]").value(2025))
                .andExpect(jsonPath("$.distance.from").value("2025-12-20"))
                .andExpect(jsonPath("$.distance.costPerKm").value(83.33));
    }

    @Test
    @DisplayName("거리를 모르면 칸을 빼지 않고 null 로 보낸다")
    void unknownDistance() throws Exception {
        when(annualReportService.report(1L, "V10", 2026)).thenReturn(response(null));

        mockMvc.perform(get(URL).param("year", "2026").session(login()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.distance").value(nullValue()));
    }

    @ParameterizedTest
    @DisplayName("연도가 숫자가 아니면 400")
    @ValueSource(strings = {"abc", "2026.5", "", "99999999999"})
    void invalidYear(String year) throws Exception {
        mockMvc.perform(get(URL).param("year", year).session(login()))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(annualReportService);
    }

    @Test
    @DisplayName("연도를 안 보내면 400")
    void missingYear() throws Exception {
        mockMvc.perform(get(URL).session(login())).andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("로그인하지 않으면 401")
    void withoutLogin() throws Exception {
        mockMvc.perform(get(URL).param("year", "2026")).andExpect(status().isUnauthorized());
        verifyNoInteractions(annualReportService);
    }

    @Test
    @DisplayName("볼 수 없는 차면 404")
    void notFound() throws Exception {
        when(annualReportService.report(1L, "V10", 2026))
                .thenThrow(new ResourceNotFoundException(ErrorCode.VEHICLE_NOT_FOUND, "없음"));

        mockMvc.perform(get(URL).param("year", "2026").session(login()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("VEHICLE_NOT_FOUND"));
    }

    private static MockHttpSession login() {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);
        return session;
    }

    private static AnnualReportResponse response(AnnualReportResponse.Distance distance) {
        return new AnnualReportResponse(
                new AnnualReportResponse.VehicleInfo("V10", "12가3456", "현대", "아반떼", "COMBUSTION"),
                2026, List.of(2026, 2025), LocalDate.of(2026, 12, 24), "KRW", 3, 0,
                1_000_000, 70_000, 80_000, 850_000, List.of(), distance, List.of(), List.of());
    }
}
