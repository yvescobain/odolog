package com.odolog.app.photo;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.photo.domain.PhotoTarget;
import com.odolog.app.photo.domain.RecordPhoto;
import com.odolog.app.photo.dto.response.RecordPhotoResponse;
import com.odolog.app.user.UserService;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * 영수증 사진. 정비·주유·지출 기록을 리포지토리로 찾아 소유를 확인(조율 층과 같은 자리)
 * 기록 삭제 쪽은 이 서비스를 부르지 않음. 사진은 DB 의 연쇄 삭제가 지움
 */
@Service
@Transactional(readOnly = true)
public class RecordPhotoService {

    private final RecordPhotoRepository recordPhotoRepository;
    private final PhotoRules photoRules;
    private final VehicleService vehicleService;
    private final UserService userService;
    private final MaintenanceRecordRepository maintenanceRecordRepository;
    private final FuelRecordRepository fuelRecordRepository;
    private final ExpenseRepository expenseRepository;

    public RecordPhotoService(RecordPhotoRepository recordPhotoRepository, PhotoRules photoRules,
                              VehicleService vehicleService, UserService userService,
                              MaintenanceRecordRepository maintenanceRecordRepository,
                              FuelRecordRepository fuelRecordRepository, ExpenseRepository expenseRepository) {
        this.recordPhotoRepository = recordPhotoRepository;
        this.photoRules = photoRules;
        this.vehicleService = vehicleService;
        this.userService = userService;
        this.maintenanceRecordRepository = maintenanceRecordRepository;
        this.fuelRecordRepository = fuelRecordRepository;
        this.expenseRepository = expenseRepository;
    }

    @Transactional
    public RecordPhotoResponse attach(Long requesterId, String vehicleId, PhotoTarget target, String recordId,
                                      byte[] content) {
        PhotoRules.rejectInvalid(content);
        // 사용자 행 → 차량 행 순서로 잠금(규칙 13). 사용자는 계정 총량, 차량은 기록 삭제·기록당 장수와 순서를 맞춤
        userService.findByIdForUpdate(requesterId);
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);

        RecordPhoto photo = switch (target) {
            case MAINTENANCE -> {
                var record = maintenanceRecordRepository.findByPublicIdAndVehicleId(recordId, vehicle.getId())
                        .orElseThrow(() -> notFound(ErrorCode.MAINTENANCE_RECORD_NOT_FOUND, recordId));
                rejectFull(recordPhotoRepository.countByMaintenanceRecordId(record.getId()));
                yield RecordPhoto.of(record, content);
            }
            case FUEL -> {
                var record = fuelRecordRepository.findByPublicIdAndVehicleId(recordId, vehicle.getId())
                        .orElseThrow(() -> notFound(ErrorCode.FUEL_RECORD_NOT_FOUND, recordId));
                rejectFull(recordPhotoRepository.countByFuelRecordId(record.getId()));
                yield RecordPhoto.of(record, content);
            }
            case EXPENSE -> {
                var record = expenseRepository.findByPublicIdAndVehicleId(recordId, vehicle.getId())
                        .orElseThrow(() -> notFound(ErrorCode.EXPENSE_NOT_FOUND, recordId));
                rejectFull(recordPhotoRepository.countByExpenseId(record.getId()));
                yield RecordPhoto.of(record, content);
            }
        };

        // 남의 차량이면 위에서 404. 총량은 소유가 확인된 뒤에만 말함
        // 총량은 차 주인의 계정 기준. 공유받은 사람이 올린 사진도 주인의 차에 쌓임
        photoRules.rejectOverTotal(vehicle.getOwner().getId());
        recordPhotoRepository.save(photo);
        return new RecordPhotoResponse(photo.getPublicId(), recordId);
    }

    public List<RecordPhotoResponse> findByVehicle(Long requesterId, String vehicleId) {
        Long id = vehicleService.findAccessibleVehicle(requesterId, vehicleId).getId();
        return recordPhotoRepository.findListByVehicleId(id);
    }

    public byte[] findContent(Long requesterId, String vehicleId, String photoId) {
        Long id = vehicleService.findAccessibleVehicle(requesterId, vehicleId).getId();
        return recordPhotoRepository.findContent(photoId, id)
                .orElseThrow(() -> notFound(ErrorCode.PHOTO_NOT_FOUND, photoId));
    }

    @Transactional
    public void delete(Long requesterId, String vehicleId, String photoId) {
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);
        if (recordPhotoRepository.deleteByPublicIdAndVehicleId(photoId, vehicle.getId()) == 0) {
            throw notFound(ErrorCode.PHOTO_NOT_FOUND, photoId);
        }
    }

    private static void rejectFull(long count) {
        if (count >= InputLimits.MAX_PHOTOS_PER_RECORD) {
            throw new ConflictException(ErrorCode.PHOTO_LIMIT,
                    "기록 하나에 사진은 %d장까지입니다.".formatted(InputLimits.MAX_PHOTOS_PER_RECORD));
        }
    }

    private static ResourceNotFoundException notFound(ErrorCode code, String id) {
        return new ResourceNotFoundException(code, "존재하지 않는 기록·사진입니다: " + id);
    }
}
