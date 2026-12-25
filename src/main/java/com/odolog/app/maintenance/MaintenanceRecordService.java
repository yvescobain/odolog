package com.odolog.app.maintenance;

import com.odolog.app.common.dto.PageGuard;
import com.odolog.app.common.dto.SortGuard;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.validation.InputText;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceInterval;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.request.MaintenanceRecordRegisterRequest;
import com.odolog.app.maintenance.dto.request.MaintenanceRecordUpdateRequest;
import com.odolog.app.user.UserToday;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class MaintenanceRecordService {

    private final MaintenanceRecordRepository maintenanceRecordRepository;
    private final ServiceIntervalRepository serviceIntervalRepository;
    private final VehicleService vehicleService;
    private final CustomServiceTypeService customServiceTypeService;
    private final UserToday userToday;

    public MaintenanceRecordService(MaintenanceRecordRepository maintenanceRecordRepository,
                                     ServiceIntervalRepository serviceIntervalRepository,
                                     VehicleService vehicleService,
                                     CustomServiceTypeService customServiceTypeService,
                                     UserToday userToday) {
        this.maintenanceRecordRepository = maintenanceRecordRepository;
        this.serviceIntervalRepository = serviceIntervalRepository;
        this.vehicleService = vehicleService;
        this.customServiceTypeService = customServiceTypeService;
        this.userToday = userToday;
    }

    /**
     * 차량별 권장 주기 설정. 둘 다 null 이면 행 삭제(기본값 복귀)
     * 빈 행이 남으면 customized 가 거짓으로 true
     */
    @Transactional
    public void changeInterval(Long requesterId, String vehicleId, ServiceType type,
                               Integer intervalKm, Integer intervalMonths) {

        // 주기는 차의 설정이라 주인만
        Vehicle vehicle = vehicleService.findOwnedVehicleForUpdate(requesterId, vehicleId);

        serviceIntervalRepository.findByVehicleIdAndType(vehicle.getId(), type).ifPresentOrElse(
                existing -> {
                    existing.change(intervalKm, intervalMonths);
                    if (existing.isEmpty()) {
                        serviceIntervalRepository.delete(existing);
                    }
                },
                () -> {
                    if (intervalKm != null || intervalMonths != null) {
                        serviceIntervalRepository.save(
                                new ServiceInterval(vehicle, type, intervalKm, intervalMonths));
                    }
                });
    }

    /** 번호 없이. 다시 와도 새 기록 */
    @Transactional
    public MaintenanceRecord register(Long requesterId, String vehicleId, MaintenanceRecordRegisterRequest request) {
        return register(requesterId, vehicleId, request, null);
    }

    /** clientKey 가 이미 있으면 저장하지 않고 처음 기록. 그 사이 고친 값도 그대로 */
    @Transactional
    public MaintenanceRecord register(Long requesterId, String vehicleId, MaintenanceRecordRegisterRequest request,
                                      String clientKey) {
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);
        Optional<MaintenanceRecord> already = clientKey == null
                ? Optional.empty() : maintenanceRecordRepository.findByClientKeyAndVehicleId(clientKey, vehicle.getId());
        if (already.isPresent()) {
            return already.get();
        }
        userToday.rejectOutOfRange(requesterId, request.serviceDate(), "serviceDate");

        // 만든 종류는 차 주인의 것. 공유받은 사람도 주인의 종류로 적음
        CustomServiceType customType = customTypeOf(vehicle.getOwner().getId(), request.type(), request.customTypeId());

        // 통화는 기록 시점의 사용자 설정
        MaintenanceRecord record = new MaintenanceRecord(vehicle, request.type(), customType,
                InputText.optional(request.description()),
                request.cost(), vehicle.getOwner().getCurrency(),
                request.serviceOdometer(), request.serviceDate());
        record.identifyBy(clientKey);

        // 정비 시점 주행거리가 더 크면 차량도 갱신. 주유와 같은 규칙
        if (request.serviceOdometer() != null) {
            vehicle.liftOdometerTo(request.serviceOdometer());
        }

        return maintenanceRecordRepository.save(record);
    }

    /** 화면이 쓰는 속성만 정렬 허용 */
    private static final Set<String> SORTABLE =
            Set.of("serviceDate", "id", "cost", "serviceOdometer", "type");

    /** 이 차에 적을 수 있는 만든 종류. 차 주인의 것(공유받은 사람의 폼도 이것을 씀) */
    public List<CustomServiceType> findServiceTypes(Long requesterId, String vehicleId) {
        Vehicle vehicle = vehicleService.findAccessibleVehicle(requesterId, vehicleId);
        return customServiceTypeService.findMine(vehicle.getOwner().getId());
    }

    /** 둘 다 null 이면 전체. 만든 종류가 있으면 그것으로. 소유권 검사·정렬 가드 한 곳 유지 */
    public Page<MaintenanceRecord> findByVehicle(Long requesterId, String vehicleId,
                                                 ServiceType type, String customTypeId, Pageable pageable) {
        Long id = vehicleService.findAccessibleVehicle(requesterId, vehicleId).getId();
        Pageable guarded = SortGuard.allowOnly(PageGuard.rejectOverflow(pageable), SORTABLE);

        if (customTypeId != null) {
            return maintenanceRecordRepository.findByVehicleIdAndCustomType_PublicId(id, customTypeId, guarded);
        }
        return type == null
                ? maintenanceRecordRepository.findByVehicleId(id, guarded)
                : maintenanceRecordRepository.findByVehicleIdAndType(id, type, guarded);
    }

    @Transactional
    public MaintenanceRecord update(Long requesterId, String vehicleId, String recordId,
                                     MaintenanceRecordUpdateRequest request) {
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);
        MaintenanceRecord record = findRecordInVehicle(vehicle.getId(), recordId);
        userToday.rejectOutOfRange(requesterId, request.serviceDate(), "serviceDate");

        if (request.type() != null) {
            record.changeType(request.type(), customTypeOf(vehicle.getOwner().getId(), request.type(), request.customTypeId()));
        } else if (request.customTypeId() != null) {
            throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED,
                    "customTypeId: 종류(type)와 함께 보내야 합니다.", "customTypeId");
        }
        if (request.description() != null) {
            record.changeDescription(InputText.optional(request.description()));
        }
        // 비움이 값보다 우선
        if (Boolean.TRUE.equals(request.clearCost())) {
            record.changeCost(null, record.getCurrency());
        } else if (request.cost() != null) {
            record.changeCost(request.cost(), vehicle.getOwner().getCurrency());
        }
        if (Boolean.TRUE.equals(request.clearServiceOdometer())) {
            record.changeServiceOdometer(null);
        } else if (request.serviceOdometer() != null) {
            record.changeServiceOdometer(request.serviceOdometer());
            // 수정에도 같은 규칙
            record.getVehicle().liftOdometerTo(request.serviceOdometer());
        }
        if (request.serviceDate() != null) {
            record.changeServiceDate(request.serviceDate());
        }

        return record;
    }

    @Transactional
    public void delete(Long requesterId, String vehicleId, String recordId) {
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);
        MaintenanceRecord record = findRecordInVehicle(vehicle.getId(), recordId);

        maintenanceRecordRepository.delete(record);
    }

    /** 한 차량의 이력·주기 전부 삭제. 차량 삭제 조율 전용, 소유 확인은 부르는 쪽 */
    @Transactional
    public void deleteAllOf(Long vehicleId) {
        maintenanceRecordRepository.deleteByVehicleId(vehicleId);
        serviceIntervalRepository.deleteByVehicleId(vehicleId);
    }

    /** 만든 종류는 기타(OTHER)에만. 남의 종류·없는 종류는 404 */
    private CustomServiceType customTypeOf(Long ownerId, ServiceType type, String customTypeId) {
        if (customTypeId == null) {
            return null;
        }
        if (type != ServiceType.OTHER) {
            throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED,
                    "customTypeId: 만든 종류는 기타(OTHER)로만 적습니다.", "customTypeId");
        }
        return customServiceTypeService.findForRecord(ownerId, customTypeId);
    }

    private MaintenanceRecord findRecordInVehicle(Long vehicleId, String recordId) {
        return maintenanceRecordRepository.findByPublicIdAndVehicleId(recordId, vehicleId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.MAINTENANCE_RECORD_NOT_FOUND, "존재하지 않는 정비 이력입니다: " + recordId));
    }
}
