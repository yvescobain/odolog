package com.odolog.app.vehicle;

import com.odolog.app.common.config.JpaAuditingConfig;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.domain.Vehicle;
import org.hibernate.Hibernate;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DataJpaTest
// @DataJpaTest 는 Auditing 설정 미포함. 없으면 created_at NOT NULL 위반
@Import(JpaAuditingConfig.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class VehicleRepositoryTest {

    @Autowired
    private VehicleRepository vehicleRepository;

    @Autowired
    private TestEntityManager em;

    private User owner;

    @BeforeEach
    void setUp() {
        owner = new User("owner@odolog.com", "encoded-pw", "차주");
        em.persist(owner);
    }

    @Test
    @DisplayName("차량을 저장하면 id / createdAt 이 채워지고 odometer 는 0으로 시작한다")
    void save() {
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2020);

        Vehicle saved = vehicleRepository.save(vehicle);

        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getCreatedAt()).isNotNull();
        assertThat(saved.getUpdatedAt()).isEqualTo(saved.getCreatedAt());
        assertThat(saved.getOdometer()).isZero();
    }

    @Test
    @DisplayName("공개 id 로 찾는다. 숫자 id 문자열로는 못 찾는다 — 예전 주소는 없는 차량")
    void findByPublicId() {
        Vehicle saved = vehicleRepository.save(new Vehicle(owner, "12가3456", "현대", "아반떼", 2020));
        em.flush();
        em.clear();

        assertThat(vehicleRepository.findByPublicId(saved.getPublicId()))
                .get().extracting(Vehicle::getId).isEqualTo(saved.getId());
        assertThat(vehicleRepository.findByPublicId(String.valueOf(saved.getId()))).isEmpty();
    }

    @Test
    @DisplayName("findByOwnerId 는 owner 의 id 로 페이지 단위 조회를 한다")
    void findByOwnerId() {
        em.persist(new Vehicle(owner, "12가3456", "현대", "아반떼", 2020));
        em.persist(new Vehicle(owner, "34나5678", "기아", "K5", 2022));
        em.flush();
        em.clear();

        Page<Vehicle> firstPage = vehicleRepository.findByOwnerId(owner.getId(),
                PageRequest.of(0, 1, Sort.by(Sort.Direction.DESC, "createdAt")));

        assertThat(firstPage.getContent()).hasSize(1);
        assertThat(firstPage.getTotalElements()).isEqualTo(2);
        assertThat(firstPage.getTotalPages()).isEqualTo(2);
        assertThat(firstPage.hasNext()).isTrue();
    }

    @Test
    @DisplayName("번호판 중복은 소유자 안에서만 따진다 — 다른 사람이 같은 번호판을 써도 막지 않는다")
    void existsByOwnerIdAndPlateNumber() {
        User another = new User("another@odolog.com", "encoded-pw", "다른차주");
        em.persist(another);
        em.persist(new Vehicle(owner, "12가3456", "현대", "아반떼", 2020));
        em.flush();
        em.clear();

        assertThat(vehicleRepository.existsByOwnerIdAndPlateNumber(owner.getId(), "12가3456")).isTrue();
        assertThat(vehicleRepository.existsByOwnerIdAndPlateNumber(owner.getId(), "99하9999")).isFalse();
        // 소유자가 다르면 중복 아님(중고차 이전·가족 공유)
        assertThat(vehicleRepository.existsByOwnerIdAndPlateNumber(another.getId(), "12가3456")).isFalse();
    }

    @Test
    @DisplayName("다른 사용자는 같은 번호판을 등록할 수 있다 (복합 유니크 제약 확인)")
    void samePlateNumberForDifferentOwners() {
        User another = new User("another@odolog.com", "encoded-pw", "다른차주");
        em.persist(another);

        em.persist(new Vehicle(owner, "12가3456", "현대", "아반떼", 2020));
        em.persist(new Vehicle(another, "12가3456", "현대", "아반떼", 2020));

        // 전역 유니크였다면 제약 위반
        em.flush();

        assertThat(vehicleRepository.count()).isEqualTo(2);
    }

    @Test
    @DisplayName("owner 는 LAZY 라서 차량만 조회하면 아직 초기화되지 않는다")
    void ownerIsLazy() {
        Long vehicleId = em.persistAndGetId(
                new Vehicle(owner, "12가3456", "현대", "아반떼", 2020), Long.class);
        em.flush();
        em.clear();

        Vehicle found = vehicleRepository.findById(vehicleId).orElseThrow();

        assertThat(Hibernate.isInitialized(found.getOwner())).isFalse();
        assertThat(found.getOwner().getNickname()).isEqualTo("차주");
        assertThat(Hibernate.isInitialized(found.getOwner())).isTrue();
    }

    @Test
    @DisplayName("updateOdometer 는 값을 올려주지만, 줄이려 하면 예외를 던진다")
    void updateOdometer() {
        Vehicle vehicle = new Vehicle(owner, "12가3456", "현대", "아반떼", 2020);
        em.persist(vehicle);
        em.flush();

        vehicle.updateOdometer(15000);
        em.flush();

        assertThat(vehicle.getOdometer()).isEqualTo(15000);

        assertThatThrownBy(() -> vehicle.updateOdometer(14999))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    @DisplayName("테스트 스키마의 번호판 칸은 운영과 같은 utf8mb4_unicode_ci — 아래 같은 번호판 판정의 전제")
    void testSchemaUsesProductionCollation() {
        // create-drop 표는 스키마 기본값을 물려받음. CI 컨테이너 기본(uca1400_ai_ci)이면 다른 규칙으로 통과
        Object collation = em.getEntityManager().createNativeQuery("""
                SELECT COLLATION_NAME FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vehicles' AND COLUMN_NAME = 'plate_number'
                """).getSingleResult();

        assertThat(collation).isEqualTo("utf8mb4_unicode_ci");
    }

    @Test
    @DisplayName("같은 번호판인지는 DB 정렬 규칙이 판단한다 — 전각 숫자도 같은 번호판, 자기 자신은 빼고")
    void plateEqualityFollowsCollation() {
        Vehicle mine = new Vehicle(owner, "12가3456", "현대", "아반떼", 2020);
        Vehicle other = new Vehicle(owner, "34나5678", "기아", "K5", 2021);
        em.persist(mine);
        em.persist(other);
        em.flush();
        em.clear();

        // 자바 equalsIgnoreCase 로는 다르다고 보던 값. 다른 차를 고치면 mine 과 겹침
        assertThat(vehicleRepository.existsByOwnerIdAndPlateNumberAndIdNot(owner.getId(), "１２가3456", other.getId()))
                .isTrue();
        // mine 자신을 고치면 자기 자신은 빼고 판정
        assertThat(vehicleRepository.existsByOwnerIdAndPlateNumberAndIdNot(owner.getId(), "１２가3456", mine.getId()))
                .isFalse();
        assertThat(vehicleRepository.findLockedByOwnerIdAndPlateNumber(owner.getId(), "１２가3456")).isPresent();
    }

    @Test
    @DisplayName("같은 소유자의 같은 번호판은 uk_vehicles_user_plate_number 로 막힌다 — 핸들러가 이 이름으로 PLATE_DUPLICATE 를 고름")
    void duplicatePlateReportsConstraintName() {
        vehicleRepository.saveAndFlush(new Vehicle(owner, "12가3456", "현대", "아반떼", 2020));

        assertThatThrownBy(() -> vehicleRepository.saveAndFlush(new Vehicle(owner, "12가3456", "기아", "K5", 2021)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .cause()
                .isInstanceOf(ConstraintViolationException.class)
                .extracting(cause -> ((ConstraintViolationException) cause).getConstraintName())
                .isEqualTo("uk_vehicles_user_plate_number");
    }

    @Test
    @DisplayName("공개 id 는 대소문자를 구분해 찾는다 — 대소문자만 바꾼 주소로는 열리지 않는다")
    void publicIdLookupIsCaseSensitive() {
        Vehicle saved = vehicleRepository.save(new Vehicle(owner, "12가3456", "현대", "아반떼", 2020));
        em.flush();
        // updatable = false 라 엔티티로는 못 바꿈. 대소문자가 섞인 값으로 고정
        em.getEntityManager().createNativeQuery("update vehicles set public_id = 'AbCdEfGhIjKl' where id = ?")
                .setParameter(1, saved.getId())
                .executeUpdate();
        em.clear();

        assertThat(vehicleRepository.findByPublicId("AbCdEfGhIjKl")).isPresent();
        assertThat(vehicleRepository.findByPublicId("abcdefghijkl")).isEmpty();
    }
}
