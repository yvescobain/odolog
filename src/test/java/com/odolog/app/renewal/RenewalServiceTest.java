package com.odolog.app.renewal;

import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.renewal.domain.Renewal;
import com.odolog.app.renewal.domain.RenewalKind;
import com.odolog.app.renewal.dto.request.RenewalRequest;
import com.odolog.app.renewal.dto.response.RenewalResponse;
import com.odolog.app.user.UserToday;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RenewalServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 10, 1);

    @Mock
    private RenewalRepository renewalRepository;

    @Mock
    private VehicleService vehicleService;

    @Mock
    private UserToday userToday;

    @InjectMocks
    private RenewalService renewalService;

    private Vehicle vehicle;

    @BeforeEach
    void setUp() {
        vehicle = new Vehicle(new User("me@odolog.com", "encoded", "나"), "12가3456", "현대", "아반떼", 2023);
        ReflectionTestUtils.setField(vehicle, "id", 10L);
        lenient().when(userToday.of(1L)).thenReturn(TODAY);
    }

    private Renewal renewal(Integer repeatMonths, LocalDate dueDate) {
        Renewal renewal = new Renewal(vehicle, RenewalKind.INSPECTION, null, dueDate, repeatMonths);
        ReflectionTestUtils.setField(renewal, "publicId", "R1");
        return renewal;
    }

    @Test
    @DisplayName("등록은 차량을 잠그고, 이름을 정리하고, 판정을 실어 돌려준다")
    void register() {
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(renewalRepository.save(any(Renewal.class))).thenAnswer(invocation -> invocation.getArgument(0));

        RenewalResponse response = renewalService.register(1L, "V10",
                new RenewalRequest(RenewalKind.OTHER, "  리스 만기 ", TODAY.plusDays(10), null));

        assertThat(response.name()).isEqualTo("리스 만기");
        assertThat(response.dueSoon()).isTrue();
        assertThat(response.remainingDays()).isEqualTo(10);
    }

    @Test
    @DisplayName("목록은 마감 이른 순 그대로, 사용자의 오늘로 판정한다")
    void findByVehicle() {
        when(vehicleService.findAccessibleVehicle(1L, "V10")).thenReturn(vehicle);
        when(renewalRepository.findByVehicleIdOrderByDueDateAscIdAsc(10L))
                .thenReturn(List.of(renewal(24, TODAY.minusDays(1)), renewal(12, TODAY.plusYears(1))));

        List<RenewalResponse> responses = renewalService.findByVehicle(1L, "V10");

        assertThat(responses).extracting(RenewalResponse::overdue).containsExactly(true, false);
    }

    @Test
    @DisplayName("반복하는 일의 했음은 마감을 넘기고 지우지 않는다")
    void completeRepeating() {
        Renewal inspection = renewal(24, TODAY.minusDays(1));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(renewalRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(inspection));

        renewalService.complete(1L, "V10", "R1", TODAY.minusDays(1));

        assertThat(inspection.getDueDate()).isEqualTo(TODAY.minusDays(1).plusYears(2));
        verify(renewalRepository, never()).delete(any());
    }

    @Test
    @DisplayName("한 번뿐인 일의 했음은 지운다")
    void completeOnce() {
        Renewal once = renewal(null, TODAY);
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(renewalRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(once));

        renewalService.complete(1L, "V10", "R1", null);

        verify(renewalRepository).delete(once);
    }

    @Test
    @DisplayName("화면이 본 마감일과 지금 마감일이 다르면 409, 마감을 또 넘기지 않는다")
    void completeTwiceIsRejected() {
        Renewal tax = renewal(12, TODAY.plusDays(3));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(renewalRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(tax));

        renewalService.complete(1L, "V10", "R1", TODAY.plusDays(3));
        LocalDate advanced = tax.getDueDate();

        // 같은 화면에서 한 번 더 누른 요청. 본 마감일은 처음 그대로
        assertThatThrownBy(() -> renewalService.complete(1L, "V10", "R1", TODAY.plusDays(3)))
                .isInstanceOf(ConflictException.class);
        assertThat(tax.getDueDate()).isEqualTo(advanced);
    }

    @Test
    @DisplayName("다른 차량의 일정 id 면 404")
    void notInVehicle() {
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(renewalRepository.findByPublicIdAndVehicleId("R9", 10L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> renewalService.delete(1L, "V10", "R9"))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("수정은 칸 넷을 통째로 바꾼다 — 반복을 비우면 한 번뿐이 된다")
    void updateReplaces() {
        Renewal tax = renewal(12, TODAY.plusMonths(3));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(renewalRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(tax));

        renewalService.update(1L, "V10", "R1",
                new RenewalRequest(RenewalKind.TAX, "", TODAY.plusMonths(6), null));

        assertThat(tax.getKind()).isEqualTo(RenewalKind.TAX);
        assertThat(tax.getName()).isNull();
        assertThat(tax.getRepeatMonths()).isNull();
        assertThat(tax.getDueDate()).isEqualTo(TODAY.plusMonths(6));
    }

    @Test
    @DisplayName("삭제는 차량을 잠그고 그 차량의 일정만 지운다")
    void delete() {
        Renewal tax = renewal(12, TODAY.plusDays(3));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(renewalRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(tax));

        renewalService.delete(1L, "V10", "R1");

        verify(renewalRepository).delete(tax);
    }

    @Test
    @DisplayName("남의 차·없는 차의 삭제·했음·수정은 차량 확인에서 멈추고 일정을 찾지 않는다")
    void inaccessibleVehicleStops() {
        com.odolog.app.common.exception.type.ResourceNotFoundException notFound =
                new com.odolog.app.common.exception.type.ResourceNotFoundException(
                        com.odolog.app.common.exception.ErrorCode.VEHICLE_NOT_FOUND, "없음");
        when(vehicleService.findAccessibleVehicleForUpdate(2L, "V10")).thenThrow(notFound);

        assertThatThrownBy(() -> renewalService.delete(2L, "V10", "R1")).isSameAs(notFound);
        assertThatThrownBy(() -> renewalService.complete(2L, "V10", "R1", null)).isSameAs(notFound);
        assertThatThrownBy(() -> renewalService.update(2L, "V10", "R1",
                new RenewalRequest(RenewalKind.TAX, null, TODAY, 12))).isSameAs(notFound);
        verify(renewalRepository, never()).findByPublicIdAndVehicleId(any(), any());
        verify(renewalRepository, never()).delete(any());
    }

    @Test
    @DisplayName("차량 삭제 조율은 그 차량 id 로 한 번에 지운다")
    void deleteAllOf() {
        renewalService.deleteAllOf(10L);

        verify(renewalRepository).deleteByVehicleId(10L);
    }

    @Test
    @DisplayName("마감일이 1900년 이전이거나 30년 뒤를 넘으면 등록도 수정도 400 — 연도 오타가 목록에 영영 남지 않게")
    void rejectsDueDateOutOfRange() {
        Renewal tax = renewal(12, TODAY.plusMonths(3));
        when(vehicleService.findAccessibleVehicleForUpdate(1L, "V10")).thenReturn(vehicle);
        when(renewalRepository.findByPublicIdAndVehicleId("R1", 10L)).thenReturn(Optional.of(tax));

        for (LocalDate dueDate : List.of(TODAY.plusYears(30).plusDays(1), LocalDate.of(1899, 12, 31))) {
            RenewalRequest request = new RenewalRequest(RenewalKind.TAX, null, dueDate, 12);
            assertThatThrownBy(() -> renewalService.register(1L, "V10", request))
                    .isInstanceOf(InvalidRequestException.class);
            assertThatThrownBy(() -> renewalService.update(1L, "V10", "R1", request))
                    .isInstanceOf(InvalidRequestException.class);
        }

        verify(renewalRepository, never()).save(any());
        assertThat(tax.getDueDate()).isEqualTo(TODAY.plusMonths(3));
    }
}
