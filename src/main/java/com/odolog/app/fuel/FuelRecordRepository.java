package com.odolog.app.fuel;

import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.fuel.domain.FuelRecord;
import org.springframework.data.domain.Limit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface FuelRecordRepository extends JpaRepository<FuelRecord, Long> {

    Page<FuelRecord> findByVehicleId(Long vehicleId, Pageable pageable);

    /** 타 차량 소속 기록 차단(404) */
    Optional<FuelRecord> findByPublicIdAndVehicleId(String publicId, Long vehicleId);

    /** 다시 온 같은 요청인지. 차량 행을 잠근 뒤에 불러야 앞선 저장이 보임 */
    Optional<FuelRecord> findByClientKeyAndVehicleId(String clientKey, Long vehicleId);

    /** (주행거리, id) 순서의 바로 앞 = 같은 에너지의 직전 기록. 목록·연비 계산과 같은 정렬 */
    @Query("""
            select f from FuelRecord f
            where f.vehicle.id = :vehicleId
              and f.energy = :energy
              and (f.odometer < :odometer or (f.odometer = :odometer and f.id < :id))
            order by f.odometer desc, f.id desc
            """)
    List<FuelRecord> findPreceding(@Param("vehicleId") Long vehicleId, @Param("energy") Energy energy,
                                   @Param("odometer") int odometer, @Param("id") Long id, Limit limit);

    default Optional<FuelRecord> findPrevious(Long vehicleId, Energy energy, int odometer, Long id) {
        return findPreceding(vehicleId, energy, odometer, id, Limit.of(1)).stream().findFirst();
    }

    /** 요약용 전체 조회 */
    List<FuelRecord> findAllByVehicleIdOrderByOdometerAscIdAsc(Long vehicleId);

    /** 내 차와 공유받은 차의 전부. 홈 요약·차량 목록용(내보내기는 내 차만) */
    @Query("select r from FuelRecord r where (r.vehicle.owner.id = :userId or exists (select 1 from VehicleMember m where m.vehicle = r.vehicle and m.user.id = :userId)) order by r.odometer asc, r.id asc")
    List<FuelRecord> findAllAccessibleBy(@Param("userId") Long userId);

    /** 한 사용자의 전체 주유 기록. 오름차순 */
    List<FuelRecord> findByVehicle_Owner_IdOrderByOdometerAscIdAsc(Long ownerId);

    /**
     * 차량 하나의 행을 DELETE 한 문장으로. 메서드 이름만 쓰면 전부 읽은 뒤 한 줄씩 지움
     * 앞서 넣은 행이 먼저 반영되게 flush
     */
    @Modifying(flushAutomatically = true)
    @Query("delete from FuelRecord r where r.vehicle.id = :vehicleId")
    int deleteByVehicleId(@Param("vehicleId") Long vehicleId);
}
