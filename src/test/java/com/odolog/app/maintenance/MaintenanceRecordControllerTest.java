package com.odolog.app.maintenance;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verify;
import com.odolog.app.user.domain.User;
import com.odolog.app.maintenance.dto.request.MaintenanceRecordUpdateRequest;
import com.odolog.app.maintenance.domain.CustomServiceType;
import tools.jackson.databind.ObjectMapper;
import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.request.MaintenanceRecordRegisterRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.List;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(MaintenanceRecordController.class)
class MaintenanceRecordControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private MaintenanceRecordService maintenanceRecordService;

    private MockHttpSession loginSessionOf(Long userId) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, userId);
        return session;
    }

    @Test
    @DisplayName("정비 이력 목록은 페이지 형태로 반환한다")
    void findByVehiclePaged() throws Exception {
        MaintenanceRecord record = new MaintenanceRecord(null, ServiceType.ENGINE_OIL, "정기 교체",
                50000, "KRW", 40000, LocalDate.of(2026, 1, 1));

        when(maintenanceRecordService.findByVehicle(eq(1L), eq("10"), isNull(), isNull(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(record), PageRequest.of(0, 20), 1));

        mockMvc.perform(get("/api/vehicles/10/maintenance-records").session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].type").value("ENGINE_OIL"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.totalPages").value(1))
                .andExpect(jsonPath("$.hasNext").value(false));
    }

    @Test
    @DisplayName("type 을 주면 그 종류만 조회한다 — 이력이 쌓이면 페이지를 넘겨 가며 찾게 된다")
    void findByVehicleFilteredByType() throws Exception {
        when(maintenanceRecordService.findByVehicle(eq(1L), eq("10"), eq(ServiceType.ENGINE_OIL),
                isNull(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 20), 0));

        mockMvc.perform(get("/api/vehicles/10/maintenance-records?type=ENGINE_OIL")
                        .session(loginSessionOf(1L)))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("없는 종류로 거르려 하면 400")
    void findByVehicleUnknownType() throws Exception {
        mockMvc.perform(get("/api/vehicles/10/maintenance-records?type=NOT_A_TYPE")
                        .session(loginSessionOf(1L)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("미래 날짜로 정비 이력을 등록하면 400")
    void registerFutureDateRejected() throws Exception {
        // 판정은 사용자 시간대를 아는 서비스. 여기서는 400 과 문구 전달만
        MaintenanceRecordRegisterRequest request = new MaintenanceRecordRegisterRequest(
                ServiceType.ENGINE_OIL, "정기 교체", 50000, 40000, LocalDate.of(2026, 9, 30));
        when(maintenanceRecordService.register(anyLong(), anyString(), any(MaintenanceRecordRegisterRequest.class), any()))
                .thenThrow(new InvalidRequestException(ErrorCode.FUTURE_DATE, "serviceDate: 오늘 이후 날짜는 입력할 수 없습니다."));

        mockMvc.perform(post("/api/vehicles/10/maintenance-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("오늘 날짜는 통과한다")
    void registerTodayAccepted() throws Exception {
        MaintenanceRecordRegisterRequest request = new MaintenanceRecordRegisterRequest(
                ServiceType.ENGINE_OIL, "정기 교체", 50000, 40000, LocalDate.now());

        when(maintenanceRecordService.register(anyLong(), anyString(), any(MaintenanceRecordRegisterRequest.class), any()))
                .thenReturn(new MaintenanceRecord(null, ServiceType.ENGINE_OIL, "정기 교체",
                        50000, "KRW", 40000, LocalDate.now()));

        mockMvc.perform(post("/api/vehicles/10/maintenance-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("경로 변수 타입이 안 맞으면 500이 아니라 400")
    void invalidPathVariableType() throws Exception {
        // MethodArgumentTypeMismatchException 처리 확인. 타입 있는 경로 변수는 정비 종류(enum)만
        mockMvc.perform(patch("/api/vehicles/k3Xq9mTa2LpZ/maintenance-records/intervals/NOT_A_TYPE")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"intervalKm\":10000,\"intervalMonths\":null}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("존재하지 않는 차량에 정비 이력을 등록하려 하면 404")
    void registerVehicleNotFound() throws Exception {
        when(maintenanceRecordService.register(anyLong(), anyString(), any(MaintenanceRecordRegisterRequest.class), any()))
                .thenThrow(new ResourceNotFoundException(ErrorCode.VEHICLE_NOT_FOUND, "존재하지 않는 차량입니다: 999"));

        MaintenanceRecordRegisterRequest request = new MaintenanceRecordRegisterRequest(
                ServiceType.ENGINE_OIL, "정기 교체", 50000, 40000, LocalDate.of(2026, 1, 1));

        mockMvc.perform(post("/api/vehicles/999/maintenance-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("비용·주행거리를 빼고 보내면 0 이 아니라 비운 채 저장된다 — 기억 안 나는 값")
    void registerWithoutCostAndOdometer() throws Exception {
        when(maintenanceRecordService.register(eq(1L), eq("10"), any(MaintenanceRecordRegisterRequest.class), any()))
                .thenReturn(new MaintenanceRecord(null, ServiceType.ENGINE_OIL, null,
                        null, "KRW", null, LocalDate.of(2026, 9, 1)));

        mockMvc.perform(post("/api/vehicles/10/maintenance-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"ENGINE_OIL\",\"serviceDate\":\"2026-09-01\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.cost").value(nullValue()))
                .andExpect(jsonPath("$.serviceOdometer").value(nullValue()));
    }

    @Test
    @DisplayName("종류·날짜는 여전히 필수 — 빠뜨리면 400")
    void registerMissingTypeAndDate() throws Exception {
        mockMvc.perform(post("/api/vehicles/10/maintenance-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cost\":50000}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("없는 종류를 보내면 400 — 우리 에러 모양으로, 어느 필드인지까지")
    void unknownServiceTypeIsBadRequest() throws Exception {
        // 본문 해석 실패도 message 가 있는 400
        mockMvc.perform(post("/api/vehicles/10/maintenance-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"type":"NOT_A_TYPE","cost":1000,"serviceOdometer":100,"serviceDate":"2026-09-01"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("type: 값의 형식이 올바르지 않습니다."));
    }

    @Test
    @DisplayName("날짜 형식이 깨져도 같은 모양으로 400")
    void brokenDateIsBadRequest() throws Exception {
        mockMvc.perform(post("/api/vehicles/10/maintenance-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"type":"ENGINE_OIL","cost":1000,"serviceOdometer":100,"serviceDate":"2026-13-45"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("serviceDate: 값의 형식이 올바르지 않습니다."));
    }

    @Test
    @DisplayName("JSON 이 통째로 깨지면 필드를 특정할 수 없어 일반 문구로 400")
    void brokenJsonIsBadRequest() throws Exception {
        mockMvc.perform(post("/api/vehicles/10/maintenance-records")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("요청 본문을 읽을 수 없습니다. 형식을 확인해 주세요."));
    }

    @Test
    @DisplayName("정비 이력 삭제 성공 시 204")
    void deleteSuccess() throws Exception {
        mockMvc.perform(delete("/api/vehicles/10/maintenance-records/100")
                        .session(loginSessionOf(1L)))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("만든 종류 id 로 거르면 그 id 를 서비스에 넘긴다")
    void findByVehicleFilteredByCustomType() throws Exception {
        when(maintenanceRecordService.findByVehicle(eq(1L), eq("10"), isNull(), eq("TYPE00000001"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 20), 0));

        mockMvc.perform(get("/api/vehicles/10/maintenance-records?customTypeId=TYPE00000001")
                        .session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    @DisplayName("이 차의 폼이 고를 만든 종류를 이름·주기와 함께 배열로 준다")
    void findServiceTypes() throws Exception {
        CustomServiceType dashcam = new CustomServiceType(new User("me@odolog.com", "h", "나"), "블랙박스 점검", 5000, 12);
        when(maintenanceRecordService.findServiceTypes(1L, "10")).thenReturn(List.of(dashcam));

        mockMvc.perform(get("/api/vehicles/10/maintenance-records/service-types").session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("블랙박스 점검"))
                .andExpect(jsonPath("$[0].intervalKm").value(5000))
                .andExpect(jsonPath("$[0].intervalMonths").value(12));
    }

    @Test
    @DisplayName("주기 변경은 두 값을 넘기고 204, 둘 다 비우면 기본값으로(null 둘)")
    void changeInterval() throws Exception {
        mockMvc.perform(patch("/api/vehicles/10/maintenance-records/intervals/ENGINE_OIL").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"intervalKm\":8000,\"intervalMonths\":6}"))
                .andExpect(status().isNoContent());
        mockMvc.perform(patch("/api/vehicles/10/maintenance-records/intervals/TIRE").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isNoContent());

        verify(maintenanceRecordService).changeInterval(1L, "10", ServiceType.ENGINE_OIL, 8000, 6);
        verify(maintenanceRecordService).changeInterval(1L, "10", ServiceType.TIRE, null, null);
    }

    @Test
    @DisplayName("주기가 0 이하이거나 상한을 넘으면 400, 서비스에 닿지 않는다")
    void changeIntervalValidated() throws Exception {
        for (String body : new String[] {"{\"intervalKm\":0}", "{\"intervalMonths\":-1}",
                "{\"intervalKm\":500001}", "{\"intervalMonths\":121}"}) {
            mockMvc.perform(patch("/api/vehicles/10/maintenance-records/intervals/ENGINE_OIL").session(loginSessionOf(1L))
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        verifyNoInteractions(maintenanceRecordService);
    }

    @Test
    @DisplayName("없는 정비 종류의 주기를 바꾸려 하면 400")
    void changeIntervalUnknownType() throws Exception {
        mockMvc.perform(patch("/api/vehicles/10/maintenance-records/intervals/NOPE").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"intervalKm\":8000}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(maintenanceRecordService);
    }

    @Test
    @DisplayName("수정은 고친 기록을 돌려준다")
    void update() throws Exception {
        MaintenanceRecord record = new MaintenanceRecord(null, ServiceType.TIRE, "새 메모", 70000, "KRW", 45000,
                LocalDate.of(2026, 7, 1));
        when(maintenanceRecordService.update(eq(1L), eq("10"), eq("R1"), any(MaintenanceRecordUpdateRequest.class)))
                .thenReturn(record);

        mockMvc.perform(patch("/api/vehicles/10/maintenance-records/R1").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"description\":\"새 메모\",\"cost\":70000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("TIRE"))
                .andExpect(jsonPath("$.description").value("새 메모"))
                .andExpect(jsonPath("$.cost").value(70000))
                .andExpect(jsonPath("$.currency").value("KRW"));
    }

    @Test
    @DisplayName("수정에서 음수 비용·소수 주행거리·긴 메모는 400")
    void updateValidated() throws Exception {
        for (String body : new String[] {"{\"cost\":-1}", "{\"serviceOdometer\":1.5}",
                "{\"description\":\"" + "x".repeat(256) + "\"}"}) {
            mockMvc.perform(patch("/api/vehicles/10/maintenance-records/R1").session(loginSessionOf(1L))
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(maintenanceRecordService);
    }

    @Test
    @DisplayName("로그인하지 않으면 목록·등록·수정·삭제·주기 모두 401")
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/vehicles/10/maintenance-records")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/vehicles/10/maintenance-records/service-types")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/vehicles/10/maintenance-records/R1")
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/vehicles/10/maintenance-records/R1")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/vehicles/10/maintenance-records/intervals/TIRE")
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        verifyNoInteractions(maintenanceRecordService);
    }
}
