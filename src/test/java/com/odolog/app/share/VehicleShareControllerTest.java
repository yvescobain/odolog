package com.odolog.app.share;

import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ForbiddenAccessException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.share.dto.response.InvitationPreviewResponse;
import com.odolog.app.share.dto.response.VehicleShareResponse;
import com.odolog.app.vehicle.dto.response.VehicleResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 공유 API 의 주소·세션 사용자·입력 검증·오류 응답 모양. 동작은 VehicleShareFlowTest */
@WebMvcTest(VehicleShareController.class)
class VehicleShareControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private VehicleShareService shareService;

    private MockHttpSession session;

    @BeforeEach
    void setUp() {
        session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);
    }

    @Test
    @DisplayName("관리 조회는 세션 사용자로 하고 멤버·초대·상한을 내준다")
    void find() throws Exception {
        when(shareService.find(1L, "car")).thenReturn(new VehicleShareResponse(
                List.of(new VehicleShareResponse.Member("m1", "친구", "friend@odolog.com")),
                List.of(new VehicleShareResponse.Invitation("i1", "wait@odolog.com", LocalDateTime.of(2026, 12, 27, 9, 0))),
                10));

        mockMvc.perform(get("/api/vehicles/car/shares").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members[0].id").value("m1"))
                .andExpect(jsonPath("$.members[0].nickname").value("친구"))
                .andExpect(jsonPath("$.invitations[0].email").value("wait@odolog.com"))
                .andExpect(jsonPath("$.invitations[0].expiresAt").value("2026-12-27T09:00:00"))
                .andExpect(jsonPath("$.limit").value(10));
    }

    @Test
    @DisplayName("공유받은 사람이 관리 조회를 부르면 403 이 그대로 나간다")
    void findForbidden() throws Exception {
        when(shareService.find(1L, "car")).thenThrow(new ForbiddenAccessException(ErrorCode.FORBIDDEN, "주인만"));

        mockMvc.perform(get("/api/vehicles/car/shares").session(session))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    @DisplayName("초대는 204 에 본문이 없다 — 받는 주소의 가입 여부를 말하지 않는다")
    void invite() throws Exception {
        mockMvc.perform(post("/api/vehicles/car/shares/invitations").session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"friend@odolog.com\"}"))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        verify(shareService).invite(1L, "car", "friend@odolog.com");
    }

    @Test
    @DisplayName("초대 주소가 비었거나 형식이 틀리거나 ASCII 밖이면 서비스에 닿기 전에 400 email")
    void inviteValidatesEmail() throws Exception {
        for (String email : new String[] {"", "not-an-email", "kím@odolog.com"}) {
            mockMvc.perform(post("/api/vehicles/car/shares/invitations").session(session)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"email\":\"" + email + "\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.field").value("email"));
        }
        verifyNoInteractions(shareService);
    }

    @Test
    @DisplayName("로그인하지 않았으면 일곱 경로 모두 401")
    void everyEndpointRequiresLogin() throws Exception {
        mockMvc.perform(get("/api/vehicles/car/shares")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/vehicles/car/shares/invitations")
                .contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"a@b.com\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/vehicles/car/shares/invitations/i1")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/vehicles/car/shares/members/m1")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/vehicles/car/shares/me")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/vehicle-invitations/preview")
                .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"t\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/vehicle-invitations/accept")
                .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"t\"}"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(shareService);
    }

    @Test
    @DisplayName("초대 취소·내보내기·그만두기는 경로의 id 를 넘기고 204")
    void deletes() throws Exception {
        mockMvc.perform(delete("/api/vehicles/car/shares/invitations/i1").session(session))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/vehicles/car/shares/members/m1").session(session))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/vehicles/car/shares/me").session(session))
                .andExpect(status().isNoContent());

        verify(shareService).cancelInvitation(1L, "car", "i1");
        verify(shareService).removeMember(1L, "car", "m1");
        verify(shareService).leave(1L, "car");
    }

    @Test
    @DisplayName("없는 공유를 지우면 404 SHARE_NOT_FOUND")
    void deleteNotFound() throws Exception {
        doThrow(new ResourceNotFoundException(ErrorCode.SHARE_NOT_FOUND, "없음"))
                .when(shareService).removeMember(1L, "car", "nope");

        mockMvc.perform(delete("/api/vehicles/car/shares/members/nope").session(session))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND"));
    }

    @Test
    @DisplayName("안내는 토큰을 본문으로 받아 차량·주인·내 차 여부를 내준다")
    void preview() throws Exception {
        when(shareService.preview(1L, "tok")).thenReturn(
                new InvitationPreviewResponse("현대", "아반떼", "12가3456", "주인", false, true));

        mockMvc.perform(post("/api/vehicle-invitations/preview").session(session)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"tok\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ownerNickname").value("주인"))
                .andExpect(jsonPath("$.mine").value(false))
                .andExpect(jsonPath("$.alreadyMember").value(true));
    }

    @Test
    @DisplayName("토큰이 비었거나 100자를 넘으면 400 token, 해시하지 않는다")
    void tokenValidated() throws Exception {
        for (String token : new String[] {"", "x".repeat(101)}) {
            mockMvc.perform(post("/api/vehicle-invitations/accept").session(session)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"" + token + "\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.field").value("token"));
        }
        verifyNoInteractions(shareService);
    }

    @Test
    @DisplayName("링크가 틀리면 401 이 아니라 404 SHARE_LINK_INVALID — 로그인한 채로 여는 화면이 세션 만료로 읽지 않게")
    void invalidLinkIsNotFound() throws Exception {
        when(shareService.accept(1L, "bad"))
                .thenThrow(new ResourceNotFoundException(ErrorCode.SHARE_LINK_INVALID, "만료"));
        when(shareService.preview(anyLong(), anyString()))
                .thenThrow(new ResourceNotFoundException(ErrorCode.SHARE_LINK_INVALID, "만료"));

        mockMvc.perform(post("/api/vehicle-invitations/accept").session(session)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"bad\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SHARE_LINK_INVALID"));
        mockMvc.perform(post("/api/vehicle-invitations/preview").session(session)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"bad\"}"))
                .andExpect(status().isNotFound());
    }

    private static long anyLong() {
        return org.mockito.ArgumentMatchers.anyLong();
    }

    @Test
    @DisplayName("수락은 세션 사용자와 본문 토큰으로 하고 받은 차량을 MEMBER 로 돌려준다")
    void accept() throws Exception {
        when(shareService.accept(1L, "tok")).thenReturn(new VehicleResponse("CAR000000001", "12가3456", "현대", "아반떼",
                2023, 1000, null, null, "COMBUSTION", null, null, null, null, null, VehicleResponse.MEMBER, "주인", "KRW"));

        mockMvc.perform(post("/api/vehicle-invitations/accept").session(session)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"tok\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("CAR000000001"))
                .andExpect(jsonPath("$.role").value("MEMBER"))
                .andExpect(jsonPath("$.ownerNickname").value("주인"));
    }
}
