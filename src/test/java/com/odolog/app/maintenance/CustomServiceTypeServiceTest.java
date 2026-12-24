package com.odolog.app.maintenance;

import org.mockito.ArgumentCaptor;
import com.odolog.app.user.domain.User;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ApiException;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.request.CustomServiceTypeRequest;
import com.odolog.app.user.UserService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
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
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CustomServiceTypeServiceTest {

    @Mock
    private CustomServiceTypeRepository customServiceTypeRepository;

    @Mock
    private MaintenanceRecordRepository maintenanceRecordRepository;

    @Mock
    private UserService userService;

    @InjectMocks
    private CustomServiceTypeService customServiceTypeService;

    @Test
    @DisplayName("주기가 하나도 없으면 400 — 다음 정비를 말할 수 없는 종류")
    void createRequiresInterval() {
        assertThatThrownBy(() -> customServiceTypeService.create(1L,
                new CustomServiceTypeRequest("블랙박스 점검", null, null)))
                .isInstanceOf(InvalidRequestException.class)
                .satisfies(e -> assertThat(((ApiException) e).getField()).isEqualTo("intervalKm"));
        verify(customServiceTypeRepository, never()).save(any());
    }

    @Test
    @DisplayName("200개를 만들었으면 409 SERVICE_TYPE_LIMIT — 가져오기가 받는 수를 넘지 않게")
    void createRejectsOverLimit() {
        when(customServiceTypeRepository.countByOwnerId(1L)).thenReturn((long) InputLimits.MAX_CUSTOM_SERVICE_TYPES);

        assertThatThrownBy(() -> customServiceTypeService.create(1L,
                new CustomServiceTypeRequest("블랙박스 점검", null, 12)))
                .isInstanceOf(ConflictException.class)
                .satisfies(e -> assertThat(((ApiException) e).getCode()).isEqualTo(ErrorCode.SERVICE_TYPE_LIMIT));
        // 상한을 셀 때 사용자 행을 먼저 잠금
        verify(userService).findByIdForUpdate(1L);
        verify(customServiceTypeRepository, never()).save(any());
    }

    @Test
    @DisplayName("같은 이름이 있으면 409 SERVICE_TYPE_DUPLICATE — 이름은 앞뒤 공백을 지운 값으로 묻는다")
    void createRejectsDuplicate() {
        when(customServiceTypeRepository.existsByOwnerIdAndName(1L, "블랙박스 점검")).thenReturn(true);

        assertThatThrownBy(() -> customServiceTypeService.create(1L,
                new CustomServiceTypeRequest("  블랙박스 점검 ", null, 12)))
                .isInstanceOf(ConflictException.class)
                .satisfies(e -> assertThat(((ApiException) e).getCode()).isEqualTo(ErrorCode.SERVICE_TYPE_DUPLICATE));
    }

    @Test
    @DisplayName("수정은 자기 자신을 빼고 이름을 견준다")
    void updateExcludesSelf() {
        CustomServiceType type = new CustomServiceType(null, "블랙박스", null, 12);
        ReflectionTestUtils.setField(type, "id", 7L);
        when(customServiceTypeRepository.findByPublicIdAndOwnerId("TYPE00000001", 1L)).thenReturn(Optional.of(type));
        when(customServiceTypeRepository.existsByOwnerIdAndNameAndIdNot(1L, "블랙박스 점검", 7L)).thenReturn(false);

        customServiceTypeService.update(1L, "TYPE00000001", new CustomServiceTypeRequest("블랙박스 점검", 10000, 6));

        assertThat(type.getName()).isEqualTo("블랙박스 점검");
        assertThat(type.getIntervalKm()).isEqualTo(10000);
        assertThat(type.getIntervalMonths()).isEqualTo(6);
    }

    @Test
    @DisplayName("지우면 가리키던 기록을 먼저 떼어 기타로 남기고, 그다음 종류를 지운다")
    void deleteDetachesRecordsFirst() {
        CustomServiceType type = new CustomServiceType(null, "블랙박스 점검", null, 12);
        ReflectionTestUtils.setField(type, "id", 7L);
        MaintenanceRecord record = new MaintenanceRecord(null, ServiceType.OTHER, type, null, null, "KRW", null,
                LocalDate.of(2026, 3, 1));
        when(customServiceTypeRepository.findLockedByPublicIdAndOwnerId("TYPE00000001", 1L))
                .thenReturn(Optional.of(type));
        when(maintenanceRecordRepository.findByCustomTypeId(7L)).thenReturn(List.of(record));

        customServiceTypeService.delete(1L, "TYPE00000001");

        assertThat(record.getCustomType()).isNull();
        assertThat(record.getDescription()).isEqualTo("블랙박스 점검");
        InOrder order = inOrder(maintenanceRecordRepository, customServiceTypeRepository);
        order.verify(maintenanceRecordRepository).flush();
        order.verify(customServiceTypeRepository).delete(type);
    }

    @Test
    @DisplayName("남의 종류·없는 종류는 404 SERVICE_TYPE_NOT_FOUND")
    void foreignTypeIsNotFound() {
        when(customServiceTypeRepository.findSharedByPublicIdAndOwnerId("TYPE00000001", 1L))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> customServiceTypeService.findForRecord(1L, "TYPE00000001"))
                .isInstanceOf(ResourceNotFoundException.class)
                .satisfies(e -> assertThat(((ApiException) e).getCode()).isEqualTo(ErrorCode.SERVICE_TYPE_NOT_FOUND));
    }

    @Test
    @DisplayName("만들기는 잠근 사용자를 주인으로, 지운 이름과 주기로 저장한다")
    void createSavesTrimmedName() {
        User owner = new User("me@odolog.com", "hash", "나");
        when(userService.findByIdForUpdate(1L)).thenReturn(owner);
        when(customServiceTypeRepository.save(any(CustomServiceType.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CustomServiceType saved = customServiceTypeService.create(1L, new CustomServiceTypeRequest("  블랙박스 점검 ", 10000, null));

        assertThat(saved.getOwner()).isSameAs(owner);
        assertThat(saved.getName()).isEqualTo("블랙박스 점검");
        assertThat(saved.getIntervalKm()).isEqualTo(10000);
        assertThat(saved.getIntervalMonths()).isNull();
    }

    @Test
    @DisplayName("목록은 리포지토리의 이름 순 그대로")
    void findMineDelegates() {
        CustomServiceType type = new CustomServiceType(null, "블랙박스", null, 12);
        when(customServiceTypeRepository.findByOwnerIdOrderByNameAscIdAsc(1L)).thenReturn(List.of(type));

        assertThat(customServiceTypeService.findMine(1L)).containsExactly(type);
    }

    @Test
    @DisplayName("이름을 다른 종류와 같게 고치면 409 — 바꾸지 않는다")
    void updateRejectsDuplicate() {
        CustomServiceType type = new CustomServiceType(null, "블랙박스", null, 12);
        ReflectionTestUtils.setField(type, "id", 7L);
        when(customServiceTypeRepository.findByPublicIdAndOwnerId("TYPE00000001", 1L)).thenReturn(Optional.of(type));
        when(customServiceTypeRepository.existsByOwnerIdAndNameAndIdNot(1L, "하이패스", 7L)).thenReturn(true);

        assertThatThrownBy(() -> customServiceTypeService.update(1L, "TYPE00000001", new CustomServiceTypeRequest("하이패스", null, 12)))
                .isInstanceOf(ConflictException.class)
                .satisfies(e -> assertThat(((ApiException) e).getCode()).isEqualTo(ErrorCode.SERVICE_TYPE_DUPLICATE));
        assertThat(type.getName()).isEqualTo("블랙박스");
    }

    @Test
    @DisplayName("남의 종류는 고치지도 지우지도 못한다 — 404")
    void foreignTypeCannotBeChanged() {
        when(customServiceTypeRepository.findByPublicIdAndOwnerId("TYPE00000001", 1L)).thenReturn(Optional.empty());
        when(customServiceTypeRepository.findLockedByPublicIdAndOwnerId("TYPE00000001", 1L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> customServiceTypeService.update(1L, "TYPE00000001", new CustomServiceTypeRequest("x", null, 12)))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> customServiceTypeService.delete(1L, "TYPE00000001"))
                .isInstanceOf(ResourceNotFoundException.class);
        verify(customServiceTypeRepository, never()).delete(any());
    }

    @Test
    @DisplayName("기록이 가리킬 종류는 공유 잠금 조회로 찾는다")
    void findForRecordUsesSharedLock() {
        CustomServiceType type = new CustomServiceType(null, "블랙박스", null, 12);
        when(customServiceTypeRepository.findSharedByPublicIdAndOwnerId("TYPE00000001", 1L)).thenReturn(Optional.of(type));

        assertThat(customServiceTypeService.findForRecord(1L, "TYPE00000001")).isSameAs(type);
    }

    @Test
    @DisplayName("수정으로 주기를 둘 다 비우면 400 이고 그대로다 — 만들 때만 막으면 다음 정비가 말없이 사라진다")
    void updateRequiresInterval() {
        CustomServiceType type = new CustomServiceType(null, "블랙박스", null, 12);
        ReflectionTestUtils.setField(type, "id", 7L);
        when(customServiceTypeRepository.findByPublicIdAndOwnerId("TYPE00000001", 1L)).thenReturn(Optional.of(type));

        assertThatThrownBy(() -> customServiceTypeService.update(1L, "TYPE00000001",
                new CustomServiceTypeRequest("블랙박스", null, null)))
                .isInstanceOf(InvalidRequestException.class);

        assertThat(type.getIntervalMonths()).isEqualTo(12);
    }
}
