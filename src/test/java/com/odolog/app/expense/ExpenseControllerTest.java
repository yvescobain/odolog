package com.odolog.app.expense;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.expense.dto.request.ExpenseUpdateRequest;
import com.odolog.app.common.auth.SessionConst;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.expense.dto.request.ExpenseRegisterRequest;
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

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ExpenseController.class)
class ExpenseControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ExpenseService expenseService;

    private MockHttpSession loginSessionOf(Long userId) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SessionConst.LOGIN_USER_ID, userId);
        return session;
    }

    @Test
    @DisplayName("지출 목록은 페이지 형태로 반환한다")
    void findByVehiclePaged() throws Exception {
        Expense expense = new Expense(null, ExpenseCategory.INSURANCE, 900000, "KRW",
                LocalDate.of(2026, 3, 1), "자동차보험");
        when(expenseService.findByVehicle(eq(1L), eq("V10"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(expense), PageRequest.of(0, 20), 1));

        mockMvc.perform(get("/api/vehicles/V10/expenses").session(loginSessionOf(1L)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].category").value("INSURANCE"))
                .andExpect(jsonPath("$.items[0].amount").value(900000))
                .andExpect(jsonPath("$.items[0].currency").value("KRW"))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    @DisplayName("등록 성공은 201")
    void registerCreated() throws Exception {
        when(expenseService.register(eq(1L), eq("V10"), any(ExpenseRegisterRequest.class), any()))
                .thenReturn(new Expense(null, ExpenseCategory.TOLL, 3200, "KRW", LocalDate.of(2026, 3, 1), null));

        mockMvc.perform(post("/api/vehicles/V10/expenses").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"category\":\"TOLL\",\"amount\":3200,\"expenseDate\":\"2026-03-01\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.category").value("TOLL"))
                .andExpect(jsonPath("$.memo").doesNotExist());
    }

    @Test
    @DisplayName("다시 보낸 요청을 알아볼 번호는 소문자로 맞춰 넘기고, UUID 가 아니면 400")
    void idempotencyKey() throws Exception {
        when(expenseService.register(any(), any(), any(), any()))
                .thenReturn(new Expense(null, ExpenseCategory.TOLL, 3200, "KRW", LocalDate.of(2026, 3, 1), null));
        String body = "{\"category\":\"TOLL\",\"amount\":3200,\"expenseDate\":\"2026-03-01\"}";

        mockMvc.perform(post("/api/vehicles/V10/expenses").session(loginSessionOf(1L))
                        .header("Idempotency-Key", "0F8FAD5B-D9CB-469F-A165-70867728950E")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated());
        verify(expenseService).register(eq(1L), eq("V10"), any(), eq("0f8fad5b-d9cb-469f-a165-70867728950e"));

        mockMvc.perform(post("/api/vehicles/V10/expenses").session(loginSessionOf(1L))
                        .header("Idempotency-Key", "1")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
    }

    @Test
    @DisplayName("금액이 없으면 400 — 지출은 금액이 곧 기록")
    void registerWithoutAmountRejected() throws Exception {
        mockMvc.perform(post("/api/vehicles/V10/expenses").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"category\":\"TOLL\",\"expenseDate\":\"2026-03-01\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("amount"));
        verifyNoInteractions(expenseService);
    }

    @Test
    @DisplayName("음수·소수 금액과 모르는 종류는 400")
    void registerRejectsBadValues() throws Exception {
        for (String body : List.of(
                "{\"category\":\"TOLL\",\"amount\":-1,\"expenseDate\":\"2026-03-01\"}",
                "{\"category\":\"TOLL\",\"amount\":0.5,\"expenseDate\":\"2026-03-01\"}",
                "{\"category\":\"NOT_A_CATEGORY\",\"amount\":1,\"expenseDate\":\"2026-03-01\"}")) {
            mockMvc.perform(post("/api/vehicles/V10/expenses").session(loginSessionOf(1L))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(expenseService);
    }

    @Test
    @DisplayName("로그인하지 않으면 401")
    void withoutLogin() throws Exception {
        mockMvc.perform(get("/api/vehicles/V10/expenses")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("수정은 고친 지출을 돌려준다")
    void update() throws Exception {
        when(expenseService.update(eq(1L), eq("V10"), eq("E1"), any(ExpenseUpdateRequest.class)))
                .thenReturn(new Expense(null, ExpenseCategory.PARKING, 5000, "KRW", LocalDate.of(2026, 3, 2), "주차"));

        mockMvc.perform(patch("/api/vehicles/V10/expenses/E1").session(loginSessionOf(1L))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"amount\":5000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.category").value("PARKING"))
                .andExpect(jsonPath("$.amount").value(5000))
                .andExpect(jsonPath("$.memo").value("주차"));
    }

    @Test
    @DisplayName("수정 금액이 음수·상한 초과·소수면 400, 없는 종류도 400")
    void updateValidated() throws Exception {
        for (String body : new String[] {"{\"amount\":-1}", "{\"amount\":2000000001}", "{\"amount\":1.5}",
                "{\"category\":\"FOOD\"}"}) {
            mockMvc.perform(patch("/api/vehicles/V10/expenses/E1").session(loginSessionOf(1L))
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(expenseService);
    }

    @Test
    @DisplayName("삭제는 204, 없는 지출이면 404")
    void delete_() throws Exception {
        mockMvc.perform(delete("/api/vehicles/V10/expenses/E1").session(loginSessionOf(1L)))
                .andExpect(status().isNoContent());
        verify(expenseService).delete(1L, "V10", "E1");

        doThrow(new ResourceNotFoundException(ErrorCode.EXPENSE_NOT_FOUND, "없음"))
                .when(expenseService).delete(1L, "V10", "E9");
        mockMvc.perform(delete("/api/vehicles/V10/expenses/E9").session(loginSessionOf(1L)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXPENSE_NOT_FOUND"));
    }

    @Test
    @DisplayName("로그인하지 않으면 401")
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/vehicles/V10/expenses")).andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/vehicles/V10/expenses/E1")
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/vehicles/V10/expenses/E1")).andExpect(status().isUnauthorized());
        verifyNoInteractions(expenseService);
    }
}
