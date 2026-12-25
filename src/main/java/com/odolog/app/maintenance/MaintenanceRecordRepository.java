package com.odolog.app.maintenance;

import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MaintenanceRecordRepository extends JpaRepository<MaintenanceRecord, Long> {

    // 목록은 만든 종류를 함께 읽음(이름이 응답에 실림). 트랜잭션 밖 LAZY 초기화·줄마다 조회 방지
    @EntityGraph(attributePaths = "customType")
    Page<MaintenanceRecord> findByVehicleId(Long vehicleId, Pageable pageable);

    /** 종류별 목록 */
    @EntityGraph(attributePaths = "customType")
    Page<MaintenanceRecord> findByVehicleIdAndType(Long vehicleId, ServiceType type, Pageable pageable);

    /** 만든 종류별 목록 */
    @EntityGraph(attributePaths = "customType")
    Page<MaintenanceRecord> findByVehicleIdAndCustomType_PublicId(Long vehicleId, String customTypeId,
                                                                   Pageable pageable);

    @EntityGraph(attributePaths = "customType")
    Optional<MaintenanceRecord> findByPublicIdAndVehicleId(String publicId, Long vehicleId);

    /** 다시 온 같은 요청인지. 차량 행을 잠근 뒤에 불러야 앞선 저장이 보임 */
    @EntityGraph(attributePaths = "customType")
    Optional<MaintenanceRecord> findByClientKeyAndVehicleId(String clientKey, Long vehicleId);

    /** 종류별 최신 1건용 전체 조회. 종류마다 조회 시 15쿼리 */
    @EntityGraph(attributePaths = "customType")
    List<MaintenanceRecord> findByVehicleIdOrderByServiceDateDescIdDesc(Long vehicleId);

    /** 내 차와 공유받은 차의 전부. 홈 요약·차량 목록용(내보내기는 내 차만) */
    @EntityGraph(attributePaths = "customType")
    @Query("select r from MaintenanceRecord r where (r.vehicle.owner.id = :userId or exists (select 1 from VehicleMember m where m.vehicle = r.vehicle and m.user.id = :userId)) order by r.serviceDate desc, r.id desc")
    List<MaintenanceRecord> findAllAccessibleBy(@Param("userId") Long userId);

    /** 한 사용자의 전체 정비 이력. 홈 요약·차량 목록·내보내기가 한 번에 읽음 */
    @EntityGraph(attributePaths = "customType")
    List<MaintenanceRecord> findByVehicle_Owner_IdOrderByServiceDateDescIdDesc(Long ownerId);

    /** 만든 종류를 지울 때 떼어 낼 기록. 모든 차량 */
    List<MaintenanceRecord> findByCustomTypeId(Long customTypeId);

    /**
     * 차량 하나의 행을 DELETE 한 문장으로. 메서드 이름만 쓰면 전부 읽은 뒤 한 줄씩 지움
     * 앞서 넣은 행이 먼저 반영되게 flush
     */
    @Modifying(flushAutomatically = true)
    @Query("delete from MaintenanceRecord r where r.vehicle.id = :vehicleId")
    int deleteByVehicleId(@Param("vehicleId") Long vehicleId);
}
