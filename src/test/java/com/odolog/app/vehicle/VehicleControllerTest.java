package com.odolog.app.vehicle;

import tools.jackson.databind.ObjectMapper;
import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.domain.Vehicle;
import com.odolog.app.vehicle.dto.request.UpdateOdometerRequest;
import com.odolog.app.vehicle.dto.request.VehicleRegisterRequest;
import com.odolog.app.vehicle.dto.request.VehicleUpdateRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.params.ParameterizedTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(VehicleController.class)
class VehicleControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private VehicleService vehicleService;

    private MockHttpSession loginSessionOf(Long userId) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, userId);
        return session;
    }

    @Test
    @DisplayName("로그인하지 않고 차량을 등록하면 401")
    void registerWithoutLogin() throws Exception {
        VehicleRegisterRequest request = new VehicleRegisterRequest("12가3456", "현대", "아반떼", 2023, 45000);

        mockMvc.perform(post("/api/vehicles")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("번호판을 안 보내면 400")
    void registerInvalidRequest() throws Exception {
        String invalidJson = """
                {"plateNumber": "", "manufacturer": "현대", "modelName": "아반떼", "modelYear": 2023, "odometer": 0}
                """;

        mockMvc.perform(post("/api/vehicles")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("plateNumber"));
    }

    @Test
    @DisplayName("연식을 안 보내면 400")
    void registerWithoutModelYear() throws Exception {
        String noModelYear = """
                {"plateNumber": "12가3456", "manufacturer": "현대", "modelName": "아반떼", "odometer": 0}
                """;

        mockMvc.perform(post("/api/vehicles")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(noModelYear))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("modelYear"));
    }

    @Test
    @DisplayName("연식이 범위를 벗어나면 400")
    void registerWithModelYearOutOfRange() throws Exception {
        String outOfRange = """
                {"plateNumber": "12가3456", "manufacturer": "현대", "modelName": "아반떼", "modelYear": 999999, "odometer": 0}
                """;

        mockMvc.perform(post("/api/vehicles")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(outOfRange))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("modelYear"));
    }

    @Test
    @DisplayName("로그인한 사용자가 차량을 등록하면 201과 응답 바디를 반환한다")
    void registerSuccess() throws Exception {
        User owner = new User("owner@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(owner, "id", 1L);
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", 10L);

        when(vehicleService.register(eq(1L), any(VehicleRegisterRequest.class))).thenReturn(vehicle);

        VehicleRegisterRequest request = new VehicleRegisterRequest("12가3456", "현대", "아반떼", 2023, 45000);

        mockMvc.perform(post("/api/vehicles")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.plateNumber").value("12가3456"));
    }

    @Test
    @DisplayName("차량 단건 조회 성공")
    void findOneSuccess() throws Exception {
        User owner = new User("owner@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(owner, "id", 1L);
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", 10L);

        when(vehicleService.findAccessibleVehicle(1L, "10")).thenReturn(vehicle);

        mockMvc.perform(get("/api/vehicles/10").session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plateNumber").value("12가3456"));
    }

    @Test
    @DisplayName("존재하지 않는 차량을 조회하면 404")
    void findOneNotFound() throws Exception {
        when(vehicleService.findAccessibleVehicle(1L, "999"))
                .thenThrow(new ResourceNotFoundException(ErrorCode.VEHICLE_NOT_FOUND, "존재하지 않는 차량입니다: 999"));

        mockMvc.perform(get("/api/vehicles/999").session(loginSessionOf(1L)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("VEHICLE_NOT_FOUND"))
                // 해당 없는 칸은 null 이 아니라 아예 없음
                .andExpect(jsonPath("$.field").doesNotExist());
    }

    @Test
    @DisplayName("본인 소유가 아닌 차량의 주행거리를 갱신하려 하면 404 — 존재 자체를 알리지 않는다")
    void updateOdometerForbidden() throws Exception {
        when(vehicleService.updateOdometer(eq(1L), eq("10"), any(UpdateOdometerRequest.class)))
                .thenThrow(new ResourceNotFoundException(ErrorCode.VEHICLE_NOT_FOUND, "존재하지 않는 차량입니다: 1"));

        mockMvc.perform(patch("/api/vehicles/10/odometer")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"odometer\":50000}"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("주행거리 갱신에서 odometer 를 빠뜨리면 400")
    void updateOdometerMissingValue() throws Exception {
        mockMvc.perform(patch("/api/vehicles/10/odometer")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("단건 응답의 지남 수는 0 이 아니라 null — '안 셌다' 와 '없다' 는 다르다")
    void singleResponseLeavesOverdueCountNull() throws Exception {
        // 단건 응답의 지남 수는 null. 0 은 지난 것 없음이라는 다른 뜻
        User owner = new User("owner@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(owner, "id", 1L);
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", 10L);
        when(vehicleService.findAccessibleVehicle(1L, "10")).thenReturn(vehicle);

        mockMvc.perform(get("/api/vehicles/10").session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overdueServiceCount").doesNotExist());
    }

    @Test
    @DisplayName("주행거리에 상한이 있다 — 자릿수를 크게 잘못 넣으면 차량이 그 값에 묶인다")
    void updateOdometerUpperBound() throws Exception {
        // 주행거리 상한. 한 번 들어간 큰 값은 force 정정으로만 복구
        mockMvc.perform(patch("/api/vehicles/10/odometer")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"odometer\":2000000000}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("상한 안쪽은 그대로 통과한다 — 정상 입력을 막으면 안 된다")
    void updateOdometerWithinBound() throws Exception {
        User owner = new User("owner@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(owner, "id", 1L);
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", 10L);
        when(vehicleService.updateOdometer(eq(1L), eq("10"), any(UpdateOdometerRequest.class)))
                .thenReturn(vehicle);

        // 상한 200만 km 까지는 허용
        mockMvc.perform(patch("/api/vehicles/10/odometer")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"odometer\":2000000}"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("차량 정보를 수정하면 200과 바뀐 값을 돌려준다")
    void updateVehicle() throws Exception {
        User owner = new User("owner@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(owner, "id", 1L);
        Vehicle vehicle = new Vehicle(owner, "12가3456", "기아", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", 10L);

        when(vehicleService.update(eq(1L), eq("10"), any(VehicleUpdateRequest.class))).thenReturn(vehicle);

        mockMvc.perform(patch("/api/vehicles/10")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new VehicleUpdateRequest(null, "기아", null, null))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.manufacturer").value("기아"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "red", "#12345", "#1234567", "#12345G", "123456", "#1f8a8c\\n"})
    @DisplayName("직접 고른 색이 #RRGGBB 가 아니면 등록도 수정도 400")
    void rejectMalformedCustomColor(String color) throws Exception {
        String register = """
                {"plateNumber": "12가3456", "manufacturer": "현대", "modelName": "아반떼", "modelYear": 2023,
                 "odometer": 0, "customColor": "%s"}
                """.formatted(color);
        mockMvc.perform(post("/api/vehicles").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON).content(register))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("customColor"));

        mockMvc.perform(patch("/api/vehicles/10").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"customColor\": \"%s\"}".formatted(color)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("customColor"));
    }

    @Test
    @DisplayName("로그인하지 않고 차량을 수정하면 401")
    void updateVehicleWithoutLogin() throws Exception {
        mockMvc.perform(patch("/api/vehicles/10")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"manufacturer\":\"기아\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("빈 본문은 아무 필드도 안 바꾸겠다는 뜻이라 통과한다")
    void updateVehicleWithEmptyBodyPasses() throws Exception {
        User owner = new User("owner@odolog.com", "encoded", "닉네임");
        ReflectionTestUtils.setField(owner, "id", 1L);
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", 10L);

        when(vehicleService.update(eq(1L), eq("10"), any(VehicleUpdateRequest.class))).thenReturn(vehicle);

        mockMvc.perform(patch("/api/vehicles/10")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("수정에서도 연식 범위를 벗어나면 400")
    void updateVehicleInvalidModelYear() throws Exception {
        mockMvc.perform(patch("/api/vehicles/10")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"modelYear\":1899}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("공백만으로는 수정할 수 없다 — 400")
    void updateVehicleBlankFails() throws Exception {
        mockMvc.perform(patch("/api/vehicles/10")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"manufacturer\":\"   \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("처리하지 못한 예외는 500 이되 본문은 우리 모양 — 화면이 문구를 띄울 수 있게")
    void unexpectedExceptionKeeps500WithMessage() throws Exception {
        when(vehicleService.findAccessibleVehicle(1L, "10")).thenThrow(new IllegalStateException("내부 사정 — 밖으로 나가면 안 됨"));

        mockMvc.perform(get("/api/vehicles/10").session(loginSessionOf(1L)))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message").value("서버에서 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요."));
    }

    @Test
    @DisplayName("스프링이 원래 4xx 로 답하던 예외는 상태 코드를 지킨다(405) — 전부 500 으로 삼키지 않는다")
    void frameworkClientErrorKeepsStatus() throws Exception {
        mockMvc.perform(put("/api/vehicles/10").session(loginSessionOf(1L)))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.message").value("허용되지 않는 요청 방식입니다."));
    }

    @Test
    @DisplayName("같은 차량을 동시에 고쳐 늦게 온 쪽은 409 CONCURRENT_UPDATE — 500 이 아니다")
    void concurrentUpdateIsConflict() throws Exception {
        when(vehicleService.update(any(), any(), any()))
                .thenThrow(new ObjectOptimisticLockingFailureException(Vehicle.class, 10L));

        mockMvc.perform(patch("/api/vehicles/V10")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"manufacturer\":\"기아\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONCURRENT_UPDATE"));
    }

    @Test
    @DisplayName("줄바꿈이 든 제조사는 등록에서도 400 — 수정과 같은 한 줄 규칙")
    void registerRejectsMultilineName() throws Exception {
        mockMvc.perform(post("/api/vehicles")
                        .session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"plateNumber":"12가3456","manufacturer":"현대\\n자동차","modelName":"아반떼","modelYear":2020,"odometer":0}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("manufacturer"));
    }

    @Test
    @DisplayName("여러 칸이 틀리면 요청의 칸 순서로 첫 칸을 고른다 — 실행마다 다른 칸이 나가지 않게")
    void firstInvalidFieldFollowsDeclarationOrder() throws Exception {
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/vehicles")
                            .session(loginSessionOf(1L))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"plateNumber":"","manufacturer":"","modelName":"","modelYear":1800,"odometer":-1}
                                    """))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.field").value("plateNumber"));
        }
    }
}
