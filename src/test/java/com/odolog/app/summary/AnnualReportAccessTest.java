package com.odolog.app.summary;

import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.CustomServiceTypeRepository;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.summary.dto.response.AnnualReportResponse;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleMemberRepository;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.Vehicle;
import com.odolog.app.vehicle.domain.VehicleMember;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 누가 볼 수 있는지를 실제 DB 로. 만든 종류의 이름·주인의 통화(LAZY)가 읽히는지도 함께
 * 이 클래스에 @Transactional 금지. 서비스 설정이 무시됨
 */
@SpringBootTest
class AnnualReportAccessTest {

    @Autowired
    private AnnualReportService annualReportService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private VehicleRepository vehicleRepository;

    @Autowired
    private VehicleMemberRepository memberRepository;

    @Autowired
    private MaintenanceRecordRepository maintenanceRecordRepository;

    @Autowired
    private CustomServiceTypeRepository customServiceTypeRepository;

    @Autowired
    private FuelRecordRepository fuelRecordRepository;

    private User owner;
    private User member;
    private User stranger;
    private Vehicle vehicle;

    @BeforeEach
    void setUp() {
        owner = userRepository.save(new User("owner@odolog.com", "hash", "주인"));
        member = new User("friend@odolog.com", "hash", "친구");
        // 공유받은 사람의 통화가 아니라 주인의 통화로 더하는지
        member.changeCurrency("USD");
        member = userRepository.save(member);
        stranger = userRepository.save(new User("stranger@odolog.com", "hash", "남"));

        vehicle = vehicleRepository.save(new Vehicle(owner, "12가3456", "현대", "아반떼", 2023));
        memberRepository.save(new VehicleMember(vehicle, member));

        CustomServiceType wash = customServiceTypeRepository.save(new CustomServiceType(owner, "세차", null, 1));
        maintenanceRecordRepository.save(new MaintenanceRecord(vehicle, ServiceType.OTHER, wash, null,
                30_000, "KRW", 11_000, LocalDate.of(2025, 6, 1)));
        fuelRecordRepository.save(new FuelRecord(vehicle, LocalDate.of(2025, 1, 5), 10_000,
                new BigDecimal("40"), 70_000, "KRW", null));
    }

    @AfterEach
    void tearDown() {
        fuelRecordRepository.deleteAll();
        maintenanceRecordRepository.deleteAll();
        customServiceTypeRepository.deleteAll();
        memberRepository.deleteAll();
        vehicleRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    @DisplayName("주인과 공유받은 사람은 같은 리포트를 본다")
    void ownerAndMember() {
        AnnualReportResponse mine = annualReportService.report(owner.getId(), vehicle.getPublicId(), 2025);

        assertThat(mine.currency()).isEqualTo("KRW");
        assertThat(mine.totalCost()).isEqualTo(100_000);
        assertThat(mine.distance().km()).isEqualTo(1_000);
        assertThat(mine.distance().costPerKm()).isEqualByComparingTo("100");
        assertThat(mine.services().get(0).customTypeName()).isEqualTo("세차");
        assertThat(mine.nextServices().get(0).customTypeName()).isEqualTo("세차");

        assertThat(annualReportService.report(member.getId(), vehicle.getPublicId(), 2025)).isEqualTo(mine);
    }

    @Test
    @DisplayName("남은 없는 차와 똑같은 404 — 문구에도 차이가 없다")
    void strangerGetsNotFound() {
        assertThatThrownBy(() -> annualReportService.report(stranger.getId(), vehicle.getPublicId(), 2025))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessage("존재하지 않는 차량입니다: " + vehicle.getPublicId());
        assertThatThrownBy(() -> annualReportService.report(stranger.getId(), "nosuchcar123", 2025))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessage("존재하지 않는 차량입니다: nosuchcar123");
    }

    @Test
    @DisplayName("공유를 그만두면 바로 볼 수 없다")
    void formerMember() {
        memberRepository.deleteAll();

        assertThatThrownBy(() -> annualReportService.report(member.getId(), vehicle.getPublicId(), 2025))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
