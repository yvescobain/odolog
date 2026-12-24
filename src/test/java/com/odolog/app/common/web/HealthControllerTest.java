package com.odolog.app.common.web;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class HealthControllerTest {

    private final DataSource dataSource = mock(DataSource.class);
    private final Connection connection = mock(Connection.class);
    private final MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new HealthController(dataSource)).build();

    @Test
    @DisplayName("DB 가 답하면 200, 저장하지 말라고 알리고 커넥션을 돌려준다")
    void up() throws Exception {
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.isValid(anyInt())).thenReturn(true);

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(content().json("{\"status\":\"UP\"}"));
        verify(connection).close();
    }

    @Test
    @DisplayName("DB 에 닿지 못하면 503, 원인은 싣지 않는다")
    void down() throws Exception {
        when(dataSource.getConnection()).thenThrow(new SQLException("Access denied for user"));

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(content().json("{\"status\":\"DOWN\"}", org.springframework.test.json.JsonCompareMode.STRICT));
    }

    @Test
    @DisplayName("접속은 됐는데 DB 가 답하지 않아도 503")
    void notResponding() throws Exception {
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.isValid(anyInt())).thenReturn(false);

        mockMvc.perform(get("/api/health")).andExpect(status().isServiceUnavailable());
        verify(connection).close();
    }
}
