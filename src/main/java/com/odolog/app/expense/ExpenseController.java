package com.odolog.app.expense;

import com.odolog.app.common.domain.IdempotencyKey;
import com.odolog.app.common.auth.LoginUser;
import com.odolog.app.common.dto.response.PageResponse;
import com.odolog.app.expense.dto.request.ExpenseRegisterRequest;
import com.odolog.app.expense.dto.request.ExpenseUpdateRequest;
import com.odolog.app.expense.dto.response.ExpenseResponse;
import jakarta.validation.Valid;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/vehicles/{vehicleId}/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public ExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @PostMapping
    public ResponseEntity<ExpenseResponse> register(@PathVariable String vehicleId,
                                                    @Valid @RequestBody ExpenseRegisterRequest request,
                                                    @LoginUser Long requesterId,
                                                    @RequestHeader(name = IdempotencyKey.HEADER, required = false) String clientKey) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ExpenseResponse.from(expenseService.register(requesterId, vehicleId, request,
                IdempotencyKey.normalize(clientKey))));
    }

    @GetMapping
    public ResponseEntity<PageResponse<ExpenseResponse>> findByVehicle(
            @PathVariable String vehicleId,
            @LoginUser Long requesterId,
            @ParameterObject
            @PageableDefault(size = 20, sort = {"expenseDate", "id"}, direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(PageResponse.from(
                expenseService.findByVehicle(requesterId, vehicleId, pageable).map(ExpenseResponse::from)));
    }

    @PatchMapping("/{expenseId}")
    public ResponseEntity<ExpenseResponse> update(@PathVariable String vehicleId,
                                                  @PathVariable String expenseId,
                                                  @Valid @RequestBody ExpenseUpdateRequest request,
                                                  @LoginUser Long requesterId) {
        return ResponseEntity.ok(ExpenseResponse.from(
                expenseService.update(requesterId, vehicleId, expenseId, request)));
    }

    @DeleteMapping("/{expenseId}")
    public ResponseEntity<Void> delete(@PathVariable String vehicleId,
                                       @PathVariable String expenseId,
                                       @LoginUser Long requesterId) {
        expenseService.delete(requesterId, vehicleId, expenseId);
        return ResponseEntity.noContent().build();
    }
}
