package com.odolog.app.fuel;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.fuel.domain.FuelSegment;
import com.odolog.app.fuel.dto.request.FuelRecordRegisterRequest;
import com.odolog.app.fuel.dto.request.FuelRecordUpdateRequest;
import com.odolog.app.fuel.dto.response.FuelRecordResponse;
import com.odolog.app.fuel.dto.response.FuelSummaryResponse;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(FuelRecordController.class)
class FuelRecordControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private FuelRecordService fuelRecordService;

    private MockHttpSession loginSessionOf(Long userId) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, userId);
        return session;
    }

    private FuelRecordResponse response() {
        return new FuelRecordResponse("R1", Energy.FUEL, null, LocalDate.of(2026, 9, 10), 10500,
                new BigDecimal("25.00"), null, 50000, "KRW", null, false, true, FuelSegment.LitersUse.CLOSING,
                2000L, 500, new BigDecimal("20.00"), null, false, false, false);
    }

    @Test
    @DisplayName("주유 기록 등록 성공 시 201과 연비를 함께 반환한다")
    void registerSuccess() throws Exception {
        when(fuelRecordService.register(eq(1L), eq("10"), any(), any())).thenReturn(response());

        mockMvc.perform(post("/api/vehicles/10/fuel-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fueledAt":"2026-09-10","odometer":10500,"liters":25.00,"totalCost":50000}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.efficiency").value(20.00))
                .andExpect(jsonPath("$.pricePerLiter").value(2000));
    }

    @Test
    @DisplayName("로그인하지 않고 주유 기록을 등록하면 401")
    void registerWithoutLogin() throws Exception {
        mockMvc.perform(post("/api/vehicles/10/fuel-records")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fueledAt":"2026-09-10","odometer":10500,"liters":25.00,"totalCost":50000}
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("주유량이 0이면 400 — 연비 계산이 0으로 나누기가 된다")
    void registerZeroLiters() throws Exception {
        mockMvc.perform(post("/api/vehicles/10/fuel-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fueledAt":"2026-09-10","odometer":10500,"liters":0,"totalCost":50000}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("주유량과 결제 금액은 빠뜨려도 201 — 비워 두는 것이 정상적인 사용이다")
    void registerWithoutLitersAndCost() throws Exception {
        // 영수증 분실·계기판만 기록하는 경우
        when(fuelRecordService.register(eq(1L), eq("10"), any(), any())).thenReturn(response());

        mockMvc.perform(post("/api/vehicles/10/fuel-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fueledAt":"2026-09-10","odometer":10500}
                                """))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("빠뜨리는 것과 0 은 다르다 — 0L 은 여전히 400")
    void zeroLitersStillRejected() throws Exception {
        // 비움은 모름, 0 은 0L 주유. 0 은 연비 0 으로 나누기
        mockMvc.perform(post("/api/vehicles/10/fuel-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fueledAt":"2026-09-10","odometer":10500,"liters":0,"totalCost":50000}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("수정은 clearLiters 로만 비운다 — 키가 없으면 유지")
    void updateDistinguishesAbsentFromNull() throws Exception {
        when(fuelRecordService.update(eq(1L), eq("10"), eq("5"), any())).thenReturn(response());

        // liters 키 없음 → 유지
        mockMvc.perform(patch("/api/vehicles/10/fuel-records/5")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"memo":"메모만 고친다"}
                                """))
                .andExpect(status().isOk());

        ArgumentCaptor<FuelRecordUpdateRequest> kept = ArgumentCaptor.forClass(FuelRecordUpdateRequest.class);
        verify(fuelRecordService).update(eq(1L), eq("10"), eq("5"), kept.capture());
        // null 은 안 보냄. 메모만 수정해도 주유량 유지
        assertThat(kept.getValue().liters()).isNull();

        // clearLiters 명시 시에만 비움
        mockMvc.perform(patch("/api/vehicles/10/fuel-records/5")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"clearLiters":true}
                                """))
                .andExpect(status().isOk());

        ArgumentCaptor<FuelRecordUpdateRequest> cleared = ArgumentCaptor.forClass(FuelRecordUpdateRequest.class);
        verify(fuelRecordService, times(2)).update(eq(1L), eq("10"), eq("5"), cleared.capture());
        assertThat(cleared.getValue().clearLiters()).isTrue();
    }

    @Test
    @DisplayName("미래 날짜로 주유를 등록하면 400")
    void registerFutureDateRejected() throws Exception {
        // 판정은 사용자 시간대를 아는 서비스. 여기서는 400 과 문구 전달만
        String tomorrow = LocalDate.of(2026, 9, 30).toString();
        when(fuelRecordService.register(anyLong(), anyString(), any(FuelRecordRegisterRequest.class), any()))
                .thenThrow(new InvalidRequestException(ErrorCode.FUTURE_DATE, "fueledAt: 오늘 이후 날짜는 입력할 수 없습니다."));

        mockMvc.perform(post("/api/vehicles/10/fuel-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fueledAt\":\"" + tomorrow
                                + "\",\"odometer\":10500,\"liters\":25,\"totalCost\":50000}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("주유량 소수점이 셋째 자리까지 가면 400")
    void registerTooManyDecimals() throws Exception {
        mockMvc.perform(post("/api/vehicles/10/fuel-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fueledAt":"2026-09-10","odometer":10500,"liters":25.123,"totalCost":50000}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("목록은 페이지 형태로 반환한다")
    void findByVehiclePaged() throws Exception {
        Pageable pageable = PageRequest.of(0, 20);
        when(fuelRecordService.findByVehicle(eq(1L), eq("10"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(response()), pageable, 1));

        mockMvc.perform(get("/api/vehicles/10/fuel-records").session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].efficiency").value(20.00))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.hasNext").value(false));
    }

    @Test
    @DisplayName("/summary 는 {recordId} 보다 먼저 매칭된다")
    void summaryRoutesBeforePathVariable() throws Exception {
        when(fuelRecordService.summary(1L, "10")).thenReturn(new FuelSummaryResponse(
                3, 160000L, "KRW", 0, new BigDecimal("80.00"), 1000, new BigDecimal("20.00"),
                "R3", null, 0, 0, List.of(),
                new FuelSummaryResponse.ElectricSummary(0, null, null, null, null, 0, 0, List.of())));

        mockMvc.perform(get("/api/vehicles/10/fuel-records/summary").session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageEfficiency").value(20.00))
                .andExpect(jsonPath("$.recordCount").value(3));
    }

    @Test
    @DisplayName("주유 기록 삭제 성공 시 204")
    void deleteSuccess() throws Exception {
        mockMvc.perform(delete("/api/vehicles/10/fuel-records/1").session(loginSessionOf(1L)))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("정수 칸에 소수를 보내면 400 — 0.5 가 0원으로 바뀌어 저장되지 않게")
    void rejectsFractionInIntegerField() throws Exception {
        mockMvc.perform(post("/api/vehicles/10/fuel-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fueledAt":"2026-09-10","odometer":10500,"totalCost":0.5}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("totalCost"));
    }

    @Test
    @DisplayName("숫자 칸에 문자열을 보내면 400")
    void rejectsStringInNumberField() throws Exception {
        mockMvc.perform(post("/api/vehicles/10/fuel-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fueledAt":"2026-09-10","odometer":"10500"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("odometer"));
    }
}
