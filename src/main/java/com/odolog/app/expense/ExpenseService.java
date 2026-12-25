package com.odolog.app.expense;

import com.odolog.app.common.dto.PageGuard;
import com.odolog.app.common.dto.SortGuard;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.validation.InputText;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.dto.request.ExpenseRegisterRequest;
import com.odolog.app.expense.dto.request.ExpenseUpdateRequest;
import com.odolog.app.user.UserToday;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class ExpenseService {

    /** 화면이 쓰는 속성만 정렬 허용 */
    private static final Set<String> SORTABLE = Set.of("expenseDate", "id", "amount", "category");

    private final ExpenseRepository expenseRepository;
    private final VehicleService vehicleService;
    private final UserToday userToday;

    public ExpenseService(ExpenseRepository expenseRepository, VehicleService vehicleService, UserToday userToday) {
        this.expenseRepository = expenseRepository;
        this.vehicleService = vehicleService;
        this.userToday = userToday;
    }

    /** 번호 없이. 다시 와도 새 기록 */
    @Transactional
    public Expense register(Long requesterId, String vehicleId, ExpenseRegisterRequest request) {
        return register(requesterId, vehicleId, request, null);
    }

    /** clientKey 가 이미 있으면 저장하지 않고 처음 기록. 그 사이 고친 값도 그대로 */
    @Transactional
    public Expense register(Long requesterId, String vehicleId, ExpenseRegisterRequest request, String clientKey) {
        // 차량 행 잠금. 삭제 중인 차에 기록이 끼어들면 차량 DELETE 가 FK 로 500
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);
        Optional<Expense> already = clientKey == null
                ? Optional.empty() : expenseRepository.findByClientKeyAndVehicleId(clientKey, vehicle.getId());
        if (already.isPresent()) {
            return already.get();
        }
        userToday.rejectOutOfRange(requesterId, request.expenseDate(), "expenseDate");

        // 통화는 기록 시점의 사용자 설정
        Expense expense = new Expense(vehicle, request.category(), request.amount(),
                vehicle.getOwner().getCurrency(), request.expenseDate(), InputText.optional(request.memo()));
        expense.identifyBy(clientKey);
        return expenseRepository.save(expense);
    }

    public Page<Expense> findByVehicle(Long requesterId, String vehicleId, Pageable pageable) {
        Long id = vehicleService.findAccessibleVehicle(requesterId, vehicleId).getId();
        return expenseRepository.findByVehicleId(id,
                SortGuard.allowOnly(PageGuard.rejectOverflow(pageable), SORTABLE));
    }

    @Transactional
    public Expense update(Long requesterId, String vehicleId, String expenseId, ExpenseUpdateRequest request) {
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);
        Expense expense = findInVehicle(vehicle.getId(), expenseId);
        userToday.rejectOutOfRange(requesterId, request.expenseDate(), "expenseDate");

        if (request.category() != null) {
            expense.changeCategory(request.category());
        }
        if (request.amount() != null) {
            expense.changeAmount(request.amount());
        }
        if (request.expenseDate() != null) {
            expense.changeExpenseDate(request.expenseDate());
        }
        if (request.memo() != null) {
            expense.changeMemo(InputText.optional(request.memo()));
        }
        return expense;
    }

    @Transactional
    public void delete(Long requesterId, String vehicleId, String expenseId) {
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);
        expenseRepository.delete(findInVehicle(vehicle.getId(), expenseId));
    }

    /** 한 차량의 지출 전부 삭제. 차량 삭제 조율 전용, 소유 확인은 부르는 쪽 */
    @Transactional
    public void deleteAllOf(Long vehicleId) {
        expenseRepository.deleteByVehicleId(vehicleId);
    }

    private Expense findInVehicle(Long vehicleId, String expenseId) {
        return expenseRepository.findByPublicIdAndVehicleId(expenseId, vehicleId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.EXPENSE_NOT_FOUND,
                        "존재하지 않는 지출 기록입니다: " + expenseId));
    }
}
