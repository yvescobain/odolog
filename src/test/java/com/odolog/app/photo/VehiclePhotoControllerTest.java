package com.odolog.app.photo;

import com.odolog.app.common.auth.SessionConst;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(VehiclePhotoController.class)
class VehiclePhotoControllerTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0};

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private VehiclePhotoService vehiclePhotoService;

    private static MockHttpSession login() {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, 1L);
        return session;
    }

    @Test
    @DisplayName("JPEG 바이트를 그대로 받고, 다른 형식은 415")
    void replace() throws Exception {
        mockMvc.perform(post("/api/vehicles/V10/vehicle-photo").session(login())
                        .contentType(MediaType.IMAGE_JPEG).content(JPEG))
                .andExpect(status().isOk());
        verify(vehiclePhotoService).replace(1L, "V10", JPEG);

        mockMvc.perform(post("/api/vehicles/V10/vehicle-photo").session(login())
                        .contentType(MediaType.IMAGE_PNG).content(new byte[] {1}))
                .andExpect(status().isUnsupportedMediaType());
    }

    @Test
    @DisplayName("내용은 JPEG 이고 볼 때마다 다시 묻되 같으면 304")
    void photoContent() throws Exception {
        when(vehiclePhotoService.findContent(1L, "V10", "P1")).thenReturn(JPEG);

        mockMvc.perform(get("/api/vehicles/V10/vehicle-photo/P1").session(login()))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(content().bytes(JPEG))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("private")));
        mockMvc.perform(get("/api/vehicles/V10/vehicle-photo/P1").session(login())
                        .header(HttpHeaders.IF_NONE_MATCH, "\"P1\""))
                .andExpect(status().isNotModified())
                .andExpect(content().bytes(new byte[0]));
    }

    @Test
    @DisplayName("로그인하지 않으면 401")
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/vehicles/V10/vehicle-photo/P1")).andExpect(status().isUnauthorized());
        verifyNoInteractions(vehiclePhotoService);
    }
}
