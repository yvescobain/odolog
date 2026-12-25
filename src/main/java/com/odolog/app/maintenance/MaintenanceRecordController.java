package com.odolog.app.maintenance;

import com.odolog.app.common.domain.IdempotencyKey;
import com.odolog.app.common.auth.LoginUser;
import com.odolog.app.common.dto.response.PageResponse;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.maintenance.dto.request.MaintenanceRecordRegisterRequest;
import com.odolog.app.maintenance.dto.request.MaintenanceRecordUpdateRequest;
import com.odolog.app.maintenance.dto.request.ServiceIntervalRequest;
import com.odolog.app.maintenance.dto.response.CustomServiceTypeResponse;
import com.odolog.app.maintenance.dto.response.MaintenanceRecordResponse;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;


@RestController
@RequestMapping("/api/vehicles/{vehicleId}/maintenance-records")
public class MaintenanceRecordController {

    private final MaintenanceRecordService maintenanceRecordService;

    public MaintenanceRecordController(MaintenanceRecordService maintenanceRecordService) {
        this.maintenanceRecordService = maintenanceRecordService;
    }

    @PostMapping
    public ResponseEntity<MaintenanceRecordResponse> register(@PathVariable String vehicleId,
                                                                @Valid @RequestBody MaintenanceRecordRegisterRequest request,
                                                                @LoginUser Long requesterId,
                                                                @RequestHeader(name = IdempotencyKey.HEADER, required = false) String clientKey) {
        MaintenanceRecord record = maintenanceRecordService.register(requesterId, vehicleId, request,
                IdempotencyKey.normalize(clientKey));
        return ResponseEntity.status(HttpStatus.CREATED).body(MaintenanceRecordResponse.from(record));
    }

    @GetMapping
    public ResponseEntity<PageResponse<MaintenanceRecordResponse>> findByVehicle(
            @PathVariable String vehicleId,
            @LoginUser Long requesterId,
            /** 없으면 전체. 잘못된 값은 400 */
            @RequestParam(required = false) ServiceType type,
            /** 만든 종류의 공개 id. 있으면 type 보다 우선 */
            @RequestParam(required = false) String customTypeId,
            @ParameterObject
            @PageableDefault(size = 20, sort = {"serviceDate", "id"}, direction = Sort.Direction.DESC) Pageable pageable) {

        PageResponse<MaintenanceRecordResponse> records = PageResponse.from(
                maintenanceRecordService.findByVehicle(requesterId, vehicleId, type, customTypeId, pageable)
                        .map(MaintenanceRecordResponse::from));

        return ResponseEntity.ok(records);
    }

    /** 이 차의 폼이 고를 만든 종류. 공유받은 차면 주인의 종류 */
    @GetMapping("/service-types")
    public ResponseEntity<List<CustomServiceTypeResponse>> findServiceTypes(@PathVariable String vehicleId,
                                                                            @LoginUser Long requesterId) {
        return ResponseEntity.ok(maintenanceRecordService.findServiceTypes(requesterId, vehicleId).stream()
                .map(CustomServiceTypeResponse::from)
                .toList());
    }

    /**
     * 차량별 권장 주기 설정. 204 후 화면이 /next-services(NextServiceController) 재조회
     * 의미는 전체 교체지만 PATCH 사용. PUT 추가 비용 회피, 두 값을 항상 함께 전송
     */
    @PatchMapping("/intervals/{type}")
    public ResponseEntity<Void> changeInterval(@PathVariable String vehicleId,
                                                 @PathVariable ServiceType type,
                                                 @Valid @RequestBody ServiceIntervalRequest request,
                                                 @LoginUser Long requesterId) {
        maintenanceRecordService.changeInterval(requesterId, vehicleId, type,
                request.intervalKm(), request.intervalMonths());

        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{recordId}")
    public ResponseEntity<MaintenanceRecordResponse> update(@PathVariable String vehicleId,
                                                              @PathVariable String recordId,
                                                              @Valid @RequestBody MaintenanceRecordUpdateRequest request,
                                                              @LoginUser Long requesterId) {
        MaintenanceRecord record = maintenanceRecordService.update(requesterId, vehicleId, recordId, request);
        return ResponseEntity.ok(MaintenanceRecordResponse.from(record));
    }

    @DeleteMapping("/{recordId}")
    public ResponseEntity<Void> delete(@PathVariable String vehicleId,
                                        @PathVariable String recordId,
                                        @LoginUser Long requesterId) {
        maintenanceRecordService.delete(requesterId, vehicleId, recordId);
        return ResponseEntity.noContent().build();
    }
}
