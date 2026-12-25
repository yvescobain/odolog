package com.odolog.app.expense;

import com.odolog.app.expense.domain.Expense;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    Page<Expense> findByVehicleId(Long vehicleId, Pageable pageable);

    Optional<Expense> findByPublicIdAndVehicleId(String publicId, Long vehicleId);

    /** 다시 온 같은 요청인지. 차량 행을 잠근 뒤에 불러야 앞선 저장이 보임 */
    Optional<Expense> findByClientKeyAndVehicleId(String clientKey, Long vehicleId);

    /** 한 차량 전부. 가져오기의 중복 판정용 */
    List<Expense> findByVehicleId(Long vehicleId);

    /** 내 차와 공유받은 차의 전부. 홈 요약·차량 목록용(내보내기는 내 차만) */
    @Query("select r from Expense r where (r.vehicle.owner.id = :userId or exists (select 1 from VehicleMember m where m.vehicle = r.vehicle and m.user.id = :userId)) order by r.expenseDate desc, r.id desc")
    List<Expense> findAllAccessibleBy(@Param("userId") Long userId);

    /** 한 사용자의 전체 지출. 홈 요약·내보내기가 한 번에 읽음 */
    List<Expense> findByVehicle_Owner_IdOrderByExpenseDateDescIdDesc(Long ownerId);

    /** 차량 하나의 행을 DELETE 한 문장으로. 앞서 넣은 행이 먼저 반영되게 flush */
    @Modifying(flushAutomatically = true)
    @Query("delete from Expense e where e.vehicle.id = :vehicleId")
    int deleteByVehicleId(@Param("vehicleId") Long vehicleId);
}
