package com.odolog.app.vehicle.dto.response;

import com.odolog.app.vehicle.domain.Vehicle;

public record VehicleResponse(
        /** 공개 id(12자) */
        String id,
        String plateNumber,
        String manufacturer,
        String modelName,
        Integer modelYear,
        int odometer,
        /** 차체 색 이름. 모르거나 직접 고른 색이면 null */
        String color,
        /** 직접 고른 색(#RRGGBB). 없으면 null */
        String customColor,
        /** 동력. COMBUSTION·ELECTRIC·PLUG_IN_HYBRID */
        String powertrain,
        /** 새 주유 기록의 기본 유종. 모르거나 전기차면 null */
        String fuelType,
        /** 직접 고른 차 종류. null 이면 화면이 모델명으로 짐작 */
        String bodyType,
        /** 내 차 사진의 공개 id. 없으면 null */
        String photoId,
        /**
         * 권장 주기가 지난 정비 종류 수
         * 목록 조회에서만 채움. 그 밖에서는 null(0 은 지난 것 없음이라는 뜻)
         */
        Integer overdueServiceCount,
        /** 곧 해야 할 정비 종류 수. 지난 것은 빼고 셈. 목록에서만 채움 */
        Integer dueSoonServiceCount,
        /** OWNER · MEMBER(공유받음). 화면이 주인만의 동작을 가림 */
        String role,
        /** 공유받은 차의 주인 닉네임. 내 차면 null */
        String ownerNickname,
        /** 새 기록 금액의 통화. 기록의 통화는 주인 설정을 따름 */
        String currency
) {

    public static final String OWNER = "OWNER";
    public static final String MEMBER = "MEMBER";

    /** 목록 밖 단건 응답. 지남 수 미집계. 트랜잭션 안에서(주인 LAZY) */
    public static VehicleResponse of(Vehicle vehicle, Long requesterId) {
        return of(vehicle, requesterId, null, null);
    }

    public static VehicleResponse of(Vehicle vehicle, Long requesterId,
                                     Integer overdueServiceCount, Integer dueSoonServiceCount) {
        boolean mine = vehicle.getOwner().getId().equals(requesterId);
        return new VehicleResponse(
                // 공개 id
                vehicle.getPublicId(),
                vehicle.getPlateNumber(),
                vehicle.getManufacturer(),
                vehicle.getModelName(),
                vehicle.getModelYear(),
                vehicle.getOdometer(),
                vehicle.getColor() == null ? null : vehicle.getColor().name(),
                vehicle.getCustomColor(),
                vehicle.getPowertrain().name(),
                vehicle.getFuelType() == null ? null : vehicle.getFuelType().name(),
                vehicle.getBodyType() == null ? null : vehicle.getBodyType().name(),
                vehicle.getPhotoId(),
                overdueServiceCount,
                dueSoonServiceCount,
                mine ? OWNER : MEMBER,
                mine ? null : vehicle.getOwner().getNickname(),
                vehicle.getOwner().getCurrency()
        );
    }
}
