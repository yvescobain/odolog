package com.odolog.app.photo;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.photo.domain.VehiclePhoto;
import com.odolog.app.user.UserService;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import com.odolog.app.vehicle.dto.response.VehicleResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 내 차 사진. 올리기·지우기는 주인만, 보기는 공유받은 사람도 */
@Service
@Transactional(readOnly = true)
public class VehiclePhotoService {

    private final VehiclePhotoRepository vehiclePhotoRepository;
    private final PhotoRules photoRules;
    private final VehicleService vehicleService;
    private final UserService userService;

    public VehiclePhotoService(VehiclePhotoRepository vehiclePhotoRepository, PhotoRules photoRules,
                               VehicleService vehicleService, UserService userService) {
        this.vehiclePhotoRepository = vehiclePhotoRepository;
        this.photoRules = photoRules;
        this.vehicleService = vehicleService;
        this.userService = userService;
    }

    /** 올리기. 이미 있으면 바꾸기 */
    @Transactional
    public VehicleResponse replace(Long requesterId, String vehicleId, byte[] content) {
        PhotoRules.rejectInvalid(content);
        // 사용자 행 → 차량 행 순서로 잠금(규칙 13). 영수증 사진과 같음
        userService.findByIdForUpdate(requesterId);
        Vehicle vehicle = vehicleService.findOwnedVehicleForUpdate(requesterId, vehicleId);

        // 먼저 지움. 총량이 찬 계정도 바꾸기는 되고, 차 한 대 한 장의 유니크 제약에 걸리지 않음
        vehiclePhotoRepository.deleteByVehicleId(vehicle.getId());
        photoRules.rejectOverTotal(requesterId);

        VehiclePhoto photo = vehiclePhotoRepository.save(new VehiclePhoto(vehicle, content));
        vehicle.changePhotoId(photo.getPublicId());
        return VehicleResponse.of(vehicle, requesterId);
    }

    /** 지금 사진의 공개 id 로만. 바뀐 뒤 옛 주소로는 404 */
    public byte[] findContent(Long requesterId, String vehicleId, String photoId) {
        Vehicle vehicle = vehicleService.findAccessibleVehicle(requesterId, vehicleId);
        return vehiclePhotoRepository.findContent(photoId, vehicle.getId())
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.PHOTO_NOT_FOUND,
                        "존재하지 않는 사진입니다: " + photoId));
    }

    /** 이미 없어도 성공. 두 번 눌러도 결과가 같음 */
    @Transactional
    public VehicleResponse delete(Long requesterId, String vehicleId) {
        Vehicle vehicle = vehicleService.findOwnedVehicleForUpdate(requesterId, vehicleId);
        vehiclePhotoRepository.deleteByVehicleId(vehicle.getId());
        vehicle.changePhotoId(null);
        return VehicleResponse.of(vehicle, requesterId);
    }
}
