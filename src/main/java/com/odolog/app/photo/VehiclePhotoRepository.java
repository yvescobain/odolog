package com.odolog.app.photo;

import com.odolog.app.photo.domain.VehiclePhoto;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface VehiclePhotoRepository extends JpaRepository<VehiclePhoto, Long> {

    /** 계정 전체 장수. 영수증 사진과 합쳐 총량 상한 */
    long countByVehicle_Owner_Id(Long ownerId);

    /** 내용만. 엔티티째 읽지 않음 */
    @Query("select p.content from VehiclePhoto p where p.publicId = :publicId and p.vehicle.id = :vehicleId")
    Optional<byte[]> findContent(@Param("publicId") String publicId, @Param("vehicleId") Long vehicleId);

    /** 읽지 않고 한 문장으로. 지운 행 수로 있었는지 판단 */
    @Modifying(flushAutomatically = true)
    @Query("delete from VehiclePhoto p where p.vehicle.id = :vehicleId")
    int deleteByVehicleId(@Param("vehicleId") Long vehicleId);
}
