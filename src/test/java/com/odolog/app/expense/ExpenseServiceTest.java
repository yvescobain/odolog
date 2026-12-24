package com.odolog.app.expense;

import static org.mockito.ArgumentMatchers.eq;
import java.util.List;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Sort;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.PageImpl;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.expense.dto.request.ExpenseRegisterRequest;
import com.odolog.app.expense.dto.request.ExpenseUpdateRequest;
import com.odolog.app.user.UserToday;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExpenseServiceTest {

    @Mock
    private ExpenseRepository expenseRepository;

    @Mock
    private VehicleService vehicleService;

    @Mock
    private UserToday userToday;

    @InjectMocks
    private ExpenseService expenseService;

    private Vehicle createVehicle(Long id) {
        User owner = new User("me@odolog.com", "encoded", "나");
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", id);
        return vehicle;
    }

    @Test
    @DisplayName("등록은 차량을 잠그고, 통화는 등록 시점 소유자의 통화, 빈 메모는 null")
    void registerLocksVehicleAndTakesOwnerCurrency() {
        Vehicle vehicle = createVehicle(10L);
        vehicle.getOwner().changeCurrency("USD");
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(expenseRepository.save(any(Expense.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Expense saved = expenseService.register(1L, "V10", new ExpenseRegisterRequest(
                ExpenseCategory.PARKING, 1250, LocalDate.of(2026, 1, 1), "  "));

        assertThat(saved.getAmount()).isEqualTo(1250);
        assertThat(saved.getCurrency()).isEqualTo("USD");
        assertThat(saved.getCategory()).isEqualTo(ExpenseCategory.PARKING);
        assertThat(saved.getMemo()).isNull();
        assertThat(saved.getVehicle()).isSameAs(vehicle);
    }

    @Test
    @DisplayName("사용자 기준 범위 밖 날짜면 저장하지 않는다")
    void registerRejectsOutOfRangeDate() {
        LocalDate tomorrow = LocalDate.of(2026, 9, 30);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(createVehicle(10L));
        doThrow(new InvalidRequestException(ErrorCode.FUTURE_DATE, "expenseDate: 오늘 이후 날짜는 입력할 수 없습니다."))
                .when(userToday).rejectOutOfRange(1L, tomorrow, "expenseDate");

        assertThatThrownBy(() -> expenseService.register(1L, "V10",
                new ExpenseRegisterRequest(ExpenseCategory.TAX, 100, tomorrow, null)))
                .isInstanceOf(InvalidRequestException.class);
        verify(expenseRepository, never()).save(any());
    }

    @Test
    @DisplayName("수정은 보낸 칸만 바꾸고 통화는 기록의 통화 그대로 — 설정을 바꾼 뒤 고쳐도 옛 금액의 뜻 유지")
    void updateChangesOnlySentFieldsAndKeepsCurrency() {
        Vehicle vehicle = createVehicle(10L);
        vehicle.getOwner().changeCurrency("USD");
        Expense expense = new Expense(vehicle, ExpenseCategory.WASH, 10000, "KRW",
                LocalDate.of(2026, 1, 1), "손세차");
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(expenseRepository.findByPublicIdAndVehicleId("E1", 10L)).thenReturn(Optional.of(expense));

        expenseService.update(1L, "V10", "E1", new ExpenseUpdateRequest(null, 15000, null, null));

        assertThat(expense.getAmount()).isEqualTo(15000);
        assertThat(expense.getCurrency()).isEqualTo("KRW");
        assertThat(expense.getCategory()).isEqualTo(ExpenseCategory.WASH);
        assertThat(expense.getMemo()).isEqualTo("손세차");
        assertThat(expense.getExpenseDate()).isEqualTo(LocalDate.of(2026, 1, 1));
    }

    @Test
    @DisplayName("빈 메모를 보내면 메모를 지운다")
    void updateBlankMemoClears() {
        Vehicle vehicle = createVehicle(10L);
        Expense expense = new Expense(vehicle, ExpenseCategory.WASH, 10000, "KRW",
                LocalDate.of(2026, 1, 1), "손세차");
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(expenseRepository.findByPublicIdAndVehicleId("E1", 10L)).thenReturn(Optional.of(expense));

        expenseService.update(1L, "V10", "E1", new ExpenseUpdateRequest(null, null, null, ""));

        assertThat(expense.getMemo()).isNull();
    }

    @Test
    @DisplayName("다른 차량 경로의 지출은 404 — 공개 id 를 알아도 못 건드린다")
    void deleteOtherVehicleExpenseNotFound() {
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(createVehicle(10L));
        when(expenseRepository.findByPublicIdAndVehicleId("E1", 10L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> expenseService.delete(1L, "V10", "E1"))
                .isInstanceOf(ResourceNotFoundException.class)
                .extracting("code").isEqualTo(ErrorCode.EXPENSE_NOT_FOUND);
        verify(expenseRepository, never()).delete(any());
    }

    @Test
    @DisplayName("목록은 볼 수 있는 차만, 허용 정렬에 같은 방향의 id 를 보조 키로 붙인다")
    void listGuardsSort() {
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(createVehicle(10L));
        when(expenseRepository.findByVehicleId(eq(10L), any())).thenReturn(new PageImpl<>(List.of()));

        expenseService.findByVehicle(1L, "V10", PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "amount")));

        ArgumentCaptor<Pageable> passed = ArgumentCaptor.forClass(Pageable.class);
        verify(expenseRepository).findByVehicleId(eq(10L), passed.capture());
        assertThat(passed.getValue().getSort().getOrderFor("id").getDirection()).isEqualTo(Sort.Direction.DESC);
    }

    @Test
    @DisplayName("목록은 허용 밖 정렬(연관 타기)을 400 으로 거절한다")
    void listRejectsUnknownSort() {
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(createVehicle(10L));

        assertThatThrownBy(() -> expenseService.findByVehicle(1L, "V10",
                PageRequest.of(0, 20, Sort.by("vehicle.owner.password"))))
                .isInstanceOfSatisfying(InvalidRequestException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.INVALID_SORT));
        verify(expenseRepository, never()).findByVehicleId(any(), any());
    }

    @Test
    @DisplayName("수정은 종류·날짜·메모를 보낸 대로 바꾸고, 빈 메모는 null 로 지운다")
    void updateCategoryDateMemo() {
        Vehicle vehicle = createVehicle(10L);
        Expense expense = new Expense(vehicle, ExpenseCategory.PARKING, 1000, "KRW", LocalDate.of(2026, 3, 1), "메모");
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(expenseRepository.findByPublicIdAndVehicleId("E1", 10L)).thenReturn(Optional.of(expense));

        expenseService.update(1L, "V10", "E1",
                new ExpenseUpdateRequest(ExpenseCategory.TOLL, null, LocalDate.of(2026, 3, 5), "   "));

        assertThat(expense.getCategory()).isEqualTo(ExpenseCategory.TOLL);
        assertThat(expense.getExpenseDate()).isEqualTo(LocalDate.of(2026, 3, 5));
        assertThat(expense.getMemo()).isNull();
        assertThat(expense.getAmount()).isEqualTo(1000);
    }

    @Test
    @DisplayName("수정으로 범위 밖 날짜를 넣어도 아무 칸도 바꾸지 않는다 — 등록과 같은 날짜 범위")
    void updateRejectsOutOfRangeDate() {
        Vehicle vehicle = createVehicle(10L);
        Expense expense = new Expense(vehicle, ExpenseCategory.WASH, 10000, "KRW", LocalDate.of(2026, 1, 1), null);
        LocalDate future = LocalDate.of(2999, 1, 1);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(expenseRepository.findByPublicIdAndVehicleId("E1", 10L)).thenReturn(Optional.of(expense));
        org.mockito.Mockito.doThrow(new InvalidRequestException(ErrorCode.FUTURE_DATE, "미래", "expenseDate"))
                .when(userToday).rejectOutOfRange(1L, future, "expenseDate");

        assertThatThrownBy(() -> expenseService.update(1L, "V10", "E1",
                new ExpenseUpdateRequest(null, 15000, future, null)))
                .isInstanceOf(InvalidRequestException.class);

        assertThat(expense.getAmount()).isEqualTo(10000);
        assertThat(expense.getExpenseDate()).isEqualTo(LocalDate.of(2026, 1, 1));
    }
}
