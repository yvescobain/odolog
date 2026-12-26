package com.odolog.app.photo;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.validation.InputLimits;
import org.springframework.stereotype.Component;

/** 영수증 사진과 내 차 사진이 함께 지키는 것. 형식·크기와 계정 하나의 총량 */
@Component
class PhotoRules {

    private final RecordPhotoRepository recordPhotoRepository;
    private final VehiclePhotoRepository vehiclePhotoRepository;

    PhotoRules(RecordPhotoRepository recordPhotoRepository, VehiclePhotoRepository vehiclePhotoRepository) {
        this.recordPhotoRepository = recordPhotoRepository;
        this.vehiclePhotoRepository = vehiclePhotoRepository;
    }

    /** JPEG 머리(FF D8 FF)만 받음. 화면이 다시 그려 보내므로 다른 형식은 오지 않음 */
    static void rejectInvalid(byte[] content) {
        if (content.length > InputLimits.MAX_PHOTO_BYTES) {
            throw new InvalidRequestException(ErrorCode.PHOTO_TOO_LARGE,
                    "사진은 한 장에 %d바이트까지입니다: %d".formatted(InputLimits.MAX_PHOTO_BYTES, content.length));
        }
        boolean jpeg = content.length > 3
                && content[0] == (byte) 0xFF && content[1] == (byte) 0xD8 && content[2] == (byte) 0xFF;
        if (!jpeg) {
            throw new InvalidRequestException(ErrorCode.PHOTO_INVALID, "JPEG 사진이 아닙니다.");
        }
    }

    /** 차 주인의 계정 기준. 부르는 쪽이 사용자 행이나 차량 행을 잠근 뒤에 */
    void rejectOverTotal(Long ownerId) {
        long total = recordPhotoRepository.countByVehicle_Owner_Id(ownerId)
                + vehiclePhotoRepository.countByVehicle_Owner_Id(ownerId);
        if (total >= InputLimits.MAX_PHOTOS_PER_USER) {
            throw new ConflictException(ErrorCode.PHOTO_TOTAL_LIMIT,
                    "사진은 계정 하나에 %d장까지입니다.".formatted(InputLimits.MAX_PHOTOS_PER_USER));
        }
    }
}
