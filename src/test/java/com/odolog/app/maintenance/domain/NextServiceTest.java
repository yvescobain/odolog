package com.odolog.app.maintenance.domain;

import com.odolog.app.maintenance.dto.response.NextServiceResponse;
import com.odolog.app.vehicle.domain.DrivingPace;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** 다음 정비 시점과 지남 판정. 차량 상세·홈 요약 공용 */
class NextServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 9, 25);

    private final Vehicle vehicle = new Vehicle(null, "12가3456", "현대", "아반떼", 2023);

    /** ENGINE_OIL 기본 5,000km / 6개월 */
    private MaintenanceRecord oil(int odometer, LocalDate date) {
        return record(ServiceType.ENGINE_OIL, odometer, date, 1L);
    }

    private MaintenanceRecord record(ServiceType type, int odometer, LocalDate date, Long id) {
        MaintenanceRecord record = new MaintenanceRecord(vehicle, type, null, 80000, "KRW", odometer, date);
        ReflectionTestUtils.setField(record, "id", id);
        return record;
    }

    private List<NextService> compute(List<MaintenanceRecord> records, int odometer) {
        return NextService.of(records, List.of(), odometer, TODAY);
    }

    @Test
    @DisplayName("주행거리를 넘겼으면 지난 것이다")
    void overdueByOdometer() {
        // 20,000km 정비 → 다음 25,000km, 현재 26,000km
        assertThat(compute(List.of(oil(20000, LocalDate.of(2026, 9, 1))), 26000))
                .singleElement()
                .satisfies(next -> {
                    assertThat(next.nextOdometer()).isEqualTo(25000);
                    assertThat(next.overdue()).isTrue();
                });
    }

    @Test
    @DisplayName("날짜를 넘겼으면 주행거리가 남아 있어도 지난 것이다")
    void overdueByDate() {
        // km·개월 중 먼저 오는 쪽 기준. 하나만 넘어도 지남
        assertThat(compute(List.of(oil(20000, LocalDate.of(2026, 1, 1))), 20100))
                .singleElement()
                .satisfies(next -> {
                    assertThat(next.nextDate()).isEqualTo(LocalDate.of(2026, 7, 1));
                    assertThat(next.overdue()).isTrue();
                });
    }

    @Test
    @DisplayName("둘 다 안 넘겼으면 아직이다")
    void notOverdue() {
        assertThat(compute(List.of(oil(20000, LocalDate.of(2026, 9, 1))), 21000))
                .singleElement()
                .satisfies(next -> assertThat(next.overdue()).isFalse());
    }

    @Test
    @DisplayName("딱 그 값·그 날이면 지난 것으로 본다 — '오늘까지' 가 아니라 '오늘이 그 날' 이다")
    void boundaryIsOverdue() {
        assertThat(compute(List.of(oil(20000, LocalDate.of(2026, 9, 1))), 25000)
                .get(0).overdue()).isTrue();

        // 6개월 주기라 다음 날짜가 정확히 오늘
        assertThat(compute(List.of(oil(20000, LocalDate.of(2026, 3, 25))), 20100))
                .singleElement().satisfies(next -> {
                    assertThat(next.nextDate()).isEqualTo(TODAY);
                    assertThat(next.overdue()).isTrue();
                });
    }

    @Test
    @DisplayName("주기가 없는 종류(OTHER)는 지날 수가 없다")
    void otherNeverOverdue() {
        List<MaintenanceRecord> records =
                List.of(record(ServiceType.OTHER, 10000, LocalDate.of(2020, 1, 1), 1L));

        assertThat(compute(records, 999999)).singleElement().satisfies(next -> {
            assertThat(next.nextOdometer()).isNull();
            assertThat(next.nextDate()).isNull();
            assertThat(next.overdue()).isFalse();
        });
    }

    @Test
    @DisplayName("지난 것이 먼저 온다 — 이 목록은 '뭘 해야 하나' 를 보는 자리다")
    void overdueComesFirst() {
        List<MaintenanceRecord> records = List.of(
                // WIPER 는 개월(12)만, 아직 남음
                record(ServiceType.WIPER, 20000, LocalDate.of(2026, 9, 1), 1L),
                // ENGINE_OIL 은 선언 순서가 앞이지만 지남
                record(ServiceType.ENGINE_OIL, 10000, LocalDate.of(2020, 1, 1), 2L),
                record(ServiceType.BRAKE_PAD, 20000, LocalDate.of(2026, 9, 1), 3L));

        List<NextService> results = compute(records, 21000);

        assertThat(results.get(0).type()).isEqualTo(ServiceType.ENGINE_OIL);
        assertThat(results.get(0).overdue()).isTrue();
        // 지나지 않은 것끼리는 선언 순서 유지(안정 정렬)
        assertThat(results).extracting(NextService::type)
                .containsExactly(ServiceType.ENGINE_OIL, ServiceType.BRAKE_PAD, ServiceType.WIPER);
    }

    @Test
    @DisplayName("지난 것끼리는 더 많이 지난 것이 먼저 온다 — 선언 순서가 아니다")
    void moreOverdueComesFirst() {
        List<MaintenanceRecord> records = List.of(
                // 미션오일 60,000km·48개월 → 2025. 5. 1. 지남(주기의 약 1/3 넘김)
                record(ServiceType.TRANSMISSION_FLUID, 30000, LocalDate.of(2021, 5, 1), 1L),
                // 휠 얼라인먼트 20,000km·12개월 → 2023. 1. 10. 지남(주기의 세 배 넘김)
                record(ServiceType.WHEEL_ALIGNMENT, 40000, LocalDate.of(2022, 1, 10), 2L));

        List<NextService> results = compute(records, 89150);

        assertThat(results).allMatch(NextService::overdue);
        assertThat(results).extracting(NextService::type)
                .containsExactly(ServiceType.WHEEL_ALIGNMENT, ServiceType.TRANSMISSION_FLUID);
    }

    @Test
    @DisplayName("같은 종류가 여럿이면 최신 하나만 본다")
    void latestPerType() {
        List<MaintenanceRecord> records = List.of(
                oil(10000, LocalDate.of(2020, 1, 1)),
                record(ServiceType.ENGINE_OIL, 30000, LocalDate.of(2026, 9, 1), 2L));

        assertThat(compute(records, 31000)).singleElement().satisfies(next -> {
            assertThat(next.lastOdometer()).isEqualTo(30000);
            // 최신 기록 기준 35,000km 라 아직. 옛 기록 기준이면 지남
            assertThat(next.overdue()).isFalse();
        });
    }

    @Test
    @DisplayName("이력이 없으면 빈 목록 — 15종을 '기록 없음' 으로 늘어놓지 않는다")
    void emptyWhenNoRecords() {
        assertThat(compute(List.of(), 10000)).isEmpty();
    }

    @Test
    @DisplayName("차량별 주기가 있으면 그것을 쓴다 — 합성유는 5,000km 가 아니다")
    void vehicleIntervalWins() {
        // 기본값(5,000km)이면 25,000km 에서 지남
        // 10,000km 설정 시 30,000km 까지 아직
        List<MaintenanceRecord> records = List.of(oil(20000, LocalDate.of(2026, 9, 1)));
        List<ServiceInterval> overrides =
                List.of(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 10000, null));

        assertThat(NextService.of(records, overrides, 26000, TODAY))
                .singleElement()
                .satisfies(next -> {
                    assertThat(next.nextOdometer()).isEqualTo(30000);
                    assertThat(next.intervalKm()).isEqualTo(10000);
                    assertThat(next.overdue()).isFalse();
                    assertThat(next.customized()).isTrue();
                });
    }

    @Test
    @DisplayName("한쪽만 덮어쓰면 나머지는 기본값이 남는다")
    void partialOverrideKeepsDefault() {
        // 거리만 늘리고 기간은 기본값
        List<ServiceInterval> overrides =
                List.of(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 10000, null));

        assertThat(NextService.of(List.of(oil(20000, LocalDate.of(2026, 1, 1))), overrides, 21000, TODAY))
                .singleElement()
                .satisfies(next -> {
                    assertThat(next.intervalMonths()).isEqualTo(6);
                    // 직접 정한 값은 거리뿐. 편집 폼이 개월 칸을 비워 두는 근거
                    assertThat(next.customIntervalKm()).isEqualTo(10000);
                    assertThat(next.customIntervalMonths()).isNull();
                    // 거리는 남았지만 6개월 경과 → 지남
                    assertThat(next.overdue()).isTrue();
                });
    }

    @Test
    @DisplayName("다른 종류의 설정은 섞이지 않는다")
    void overrideAppliesToItsTypeOnly() {
        List<MaintenanceRecord> records = List.of(
                oil(20000, LocalDate.of(2026, 9, 1)),
                record(ServiceType.BRAKE_PAD, 20000, LocalDate.of(2026, 9, 1), 2L));
        List<ServiceInterval> overrides =
                List.of(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 10000, null));

        assertThat(NextService.of(records, overrides, 21000, TODAY))
                .filteredOn(next -> next.type() == ServiceType.BRAKE_PAD)
                .singleElement()
                .satisfies(next -> {
                    // BRAKE_PAD 기본 20,000km
                    assertThat(next.nextOdometer()).isEqualTo(40000);
                    assertThat(next.customized()).isFalse();
                });
    }

    @Test
    @DisplayName("주행거리를 모르는 기록은 날짜 기준만 계산한다")
    void unknownOdometerUsesDateOnly() {
        MaintenanceRecord record = new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, null, null, "KRW",
                null, LocalDate.of(2026, 1, 1));
        ReflectionTestUtils.setField(record, "id", 1L);

        assertThat(compute(List.of(record), 90000))
                .singleElement()
                .satisfies(next -> {
                    assertThat(next.lastOdometer()).isNull();
                    assertThat(next.nextOdometer()).isNull();
                    assertThat(next.nextDate()).isEqualTo(LocalDate.of(2026, 7, 1));
                    // 주행거리로는 판정할 수 없어도 6개월이 지나 지남
                    assertThat(next.overdue()).isTrue();
                });
    }

    @Test
    @DisplayName("응답에 남은 km·남은 날을 싣는다 — 지났으면 음수, 홈의 다가오는 정비와 같은 계산")
    void responseCarriesRemaining() {
        int intervalKm = ServiceType.ENGINE_OIL.getRecommendedIntervalKm();
        NextService next = NextService.of(List.of(oil(20000, TODAY.minusMonths(1))), List.of(), 21000, TODAY).get(0);

        NextServiceResponse ahead = NextServiceResponse.from(next, 21000, TODAY);
        assertThat(ahead.remainingKm()).isEqualTo(20000 + intervalKm - 21000);
        assertThat(ahead.remainingDays()).isEqualTo((int) java.time.temporal.ChronoUnit.DAYS.between(TODAY, next.nextDate()));

        // 주행거리를 넘기고 날짜도 지난 날
        NextServiceResponse passed = NextServiceResponse.from(next, 20000 + intervalKm + 120, next.nextDate().plusDays(3));
        assertThat(passed.remainingKm()).isEqualTo(-120);
        assertThat(passed.remainingDays()).isEqualTo(-3);
    }

    @Test
    @DisplayName("주행거리를 안 적은 정비는 남은 km 가 null, 남은 날만 있다")
    void remainingKmNullWithoutOdometer() {
        MaintenanceRecord noOdometer = new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, null, null, "KRW", null, TODAY.minusMonths(1));
        NextService next = compute(List.of(noOdometer), 21000).get(0);

        assertThat(next.remainingKm(21000)).isNull();
        assertThat(next.remainingDays(TODAY)).isEqualTo((int) java.time.temporal.ChronoUnit.DAYS.between(TODAY, TODAY.minusMonths(1).plusMonths(6)));
    }

    @Test
    @DisplayName("응답의 기본 주기는 직접 정한 값이 아니라 종류의 기본값이다 — 편집 폼의 회색 숫자(비우면 쓰일 값)")
    void responseCarriesTypeDefaultsBesideCustomInterval() {
        NextService next = NextService.of(List.of(oil(20000, TODAY.minusMonths(1))),
                List.of(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 10000, null)), 21000, TODAY).get(0);

        NextServiceResponse response = NextServiceResponse.from(next, 21000, TODAY);

        // 적용 주기는 직접 정한 10,000km, 기본값은 종류의 값
        assertThat(response.intervalKm()).isEqualTo(10000);
        assertThat(response.defaultIntervalKm()).isEqualTo(ServiceType.ENGINE_OIL.getRecommendedIntervalKm());
        assertThat(response.defaultIntervalMonths()).isEqualTo(ServiceType.ENGINE_OIL.getRecommendedIntervalMonths());
    }

    @Test
    @DisplayName("곧: 다음 정비까지 1,000km 안이면 곧, 1,001km 남으면 아니다(경계는 지남처럼 포함)")
    void dueSoonByDistance() {
        // 엔진오일 5,000km 주기 → 다음은 25,000km. 날짜는 멀게
        List<MaintenanceRecord> records = List.of(oil(20000, TODAY.minusDays(1)));

        assertThat(compute(records, 24000).get(0).dueSoon()).isTrue();
        assertThat(compute(records, 23999).get(0).dueSoon()).isFalse();
    }

    @Test
    @DisplayName("곧: 짧은 주기(1개월·800km)에서는 정비한 날 곧이 켜지지 않고 마지막 1/5 에서만 켜진다")
    void dueSoonShrinksForShortIntervals() {
        List<ServiceInterval> monthly =
                List.of(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, null, 1));
        List<ServiceInterval> shortKm =
                List.of(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 800, null));

        // 1개월 주기, 오늘 정비 → 곧이 아님
        assertThat(NextService.of(List.of(oil(20000, TODAY)), monthly, 20000, TODAY).get(0).dueSoon()).isFalse();
        // 9/1 → 10/1 (30일). 4/5 지점은 24일째(9/25)
        assertThat(NextService.of(List.of(oil(20000, LocalDate.of(2026, 9, 1))), monthly, 20000, TODAY)
                .get(0).dueSoon()).isTrue();
        assertThat(NextService.of(List.of(oil(20000, LocalDate.of(2026, 9, 2))), monthly, 20000, TODAY)
                .get(0).dueSoon()).isFalse();

        // 800km 주기 → 640km 지점부터
        assertThat(NextService.of(List.of(oil(20000, TODAY)), shortKm, 20000, TODAY).get(0).dueSoon()).isFalse();
        assertThat(NextService.of(List.of(oil(20000, TODAY)), shortKm, 20639, TODAY).get(0).dueSoon()).isFalse();
        assertThat(NextService.of(List.of(oil(20000, TODAY)), shortKm, 20640, TODAY).get(0).dueSoon()).isTrue();
    }

    @Test
    @DisplayName("곧: 다음 정비 날짜가 한 달 안이면 곧")
    void dueSoonByDate() {
        // 6개월 주기. 5개월 전에 갈았으면 다음은 한 달 뒤 = 딱 경계
        List<MaintenanceRecord> records = List.of(oil(20000, TODAY.minusMonths(5)));

        assertThat(compute(records, 20000).get(0).dueSoon()).isTrue();
    }

    @Test
    @DisplayName("지난 것은 곧이 아니다 — 둘이 겹치면 할 일이 흐려진다. 정렬은 지남 → 곧 → 나머지")
    void overdueIsNotDueSoonAndSortsFirst() {
        List<MaintenanceRecord> records = List.of(
                oil(20000, TODAY.minusYears(1)),
                record(ServiceType.TIRE_ROTATION, 20000, TODAY.minusDays(1), 2L),
                record(ServiceType.AIR_FILTER, 20000, TODAY.minusDays(1), 3L));

        // 엔진오일은 지남, 타이어 위치 교환(10,000km)은 곧, 에어필터(20,000km)는 아직
        List<NextService> result = compute(records, 29500);

        assertThat(result.get(0).type()).isEqualTo(ServiceType.ENGINE_OIL);
        assertThat(result.get(0).overdue()).isTrue();
        assertThat(result.get(0).dueSoon()).isFalse();
        assertThat(result.get(1).dueSoon()).isTrue();
        assertThat(result.get(2).dueSoon()).isFalse();

        NextService.Counts counts = NextService.count(records, List.of(), 29500, TODAY);
        assertThat(counts.overdue()).isEqualTo(1);
        assertThat(counts.dueSoon()).isEqualTo(1);
    }

    @Test
    @DisplayName("날짜로만 지난 것끼리는 주기 중 더 많이 넘긴 쪽이 먼저 — 넘긴 날수가 아니라 주기 대비 비율")
    void overdueByDateOrderedByShareOfInterval() {
        List<MaintenanceRecord> records = List.of(
                // 냉각수 24개월 → 2026. 6. 17. 100일 지남(주기의 약 14%). km 로는 25% 남아 타이어보다 급함
                record(ServiceType.COOLANT, 20000, LocalDate.of(2024, 6, 17), 1L),
                // 타이어 위치 교환 6개월 → 2026. 7. 27. 60일 지남(주기의 약 33%)
                record(ServiceType.TIRE_ROTATION, 49000, LocalDate.of(2026, 1, 27), 2L));

        List<NextService> results = compute(records, 50000);

        assertThat(results).allMatch(NextService::overdue);
        // 선언 순서·넘긴 날수·km 비율 모두 냉각수가 앞이지만 급한 쪽(날짜 비율)으로는 타이어 위치 교환
        assertThat(results).extracting(NextService::type)
                .containsExactly(ServiceType.TIRE_ROTATION, ServiceType.COOLANT);
    }

    @Test
    @DisplayName("곧인 것끼리도 급한 순 — 남은 km 가 아니라 주기 대비 남은 비율")
    void dueSoonOrderedByShareOfInterval() {
        List<MaintenanceRecord> records = List.of(
                // 엔진오일 5,000km → 50,500km. 500km 남음(주기의 10%)
                record(ServiceType.ENGINE_OIL, 45500, LocalDate.of(2026, 9, 1), 1L),
                // 에어컨 필터 15,000km → 51,000km. 1,000km 남음(주기의 약 7%)
                record(ServiceType.CABIN_FILTER, 36000, LocalDate.of(2026, 9, 1), 2L));

        List<NextService> results = compute(records, 50000);

        assertThat(results).allMatch(NextService::dueSoon);
        assertThat(results).extracting(NextService::type)
                .containsExactly(ServiceType.CABIN_FILTER, ServiceType.ENGINE_OIL);
    }

    @Test
    @DisplayName("같은 종류는 목록 순서·id 와 무관하게 날짜가 늦은 기록을 본다")
    void latestPerTypeByDateRegardlessOfIdOrOrder() {
        List<MaintenanceRecord> records = List.of(
                record(ServiceType.ENGINE_OIL, 30000, LocalDate.of(2026, 9, 1), 1L),
                record(ServiceType.ENGINE_OIL, 10000, LocalDate.of(2020, 1, 1), 2L));

        assertThat(compute(records, 31000)).singleElement()
                .satisfies(next -> assertThat(next.lastOdometer()).isEqualTo(30000));
    }

    @Test
    @DisplayName("같은 날 같은 종류가 둘이면 나중에 넣은 것(id 가 큰 쪽)을 본다")
    void sameDateTakesLaterInserted() {
        LocalDate day = LocalDate.of(2026, 9, 1);
        List<MaintenanceRecord> records = List.of(
                record(ServiceType.ENGINE_OIL, 30000, day, 5L),
                record(ServiceType.ENGINE_OIL, 29000, day, 3L));

        assertThat(compute(records, 31000)).singleElement()
                .satisfies(next -> assertThat(next.lastOdometer()).isEqualTo(30000));
    }

    @Test
    @DisplayName("주기가 길면 곧은 다음 시점 1,000km 전부터다 — 주기의 4/5 지점은 짧은 주기에서만 쓴다")
    void dueSoonStartsAtSoonKmForLongInterval() {
        // 타이어 위치 교환 10,000km → 다음 50,000km. 4/5 지점은 48,000km, 1,000km 전은 49,000km
        List<MaintenanceRecord> records = List.of(
                record(ServiceType.TIRE_ROTATION, 40000, LocalDate.of(2026, 9, 1), 1L));

        assertThat(compute(records, 48500).get(0).dueSoon()).isFalse();
        assertThat(compute(records, 49000).get(0).dueSoon()).isTrue();
    }

    @Test
    @DisplayName("하루 평균이 있으면 주행거리 기준에 닿을 날을 예상한다")
    void estimatesDateFromPace() {
        // 하루 50km. 타이밍 벨트 100,000km 주기, 남은 5,000km → 100일 뒤
        DrivingPace pace = new DrivingPace(3000, 60);
        NextService next = NextService.of(List.of(record(ServiceType.TIMING_BELT, 20000, TODAY.minusYears(1), 1L)),
                List.of(), 115000, TODAY, pace).get(0);

        assertThat(next.estimatedDate()).isEqualTo(TODAY.plusDays(100));
        // 판정은 그대로. 예상 날이 가까워도 곧이 되지 않음
        assertThat(next.dueSoon()).isFalse();
    }

    @Test
    @DisplayName("날짜 기준이 예상보다 먼저 오면 예상을 말하지 않는다")
    void noEstimateAfterNextDate() {
        // 엔진오일 6개월 뒤가 먼저. 하루 10km 로 남은 4,000km 는 400일
        DrivingPace pace = new DrivingPace(600, 60);
        NextService next = NextService.of(List.of(oil(20000, TODAY.minusMonths(1))),
                List.of(), 21000, TODAY, pace).get(0);

        assertThat(next.estimatedDate()).isNull();
    }

    @Test
    @DisplayName("예상이 날짜 기준보다 이르면 말한다")
    void estimateBeforeNextDate() {
        // 하루 100km 로 남은 4,000km 는 40일. 날짜 기준은 5개월 뒤
        DrivingPace pace = new DrivingPace(6000, 60);
        NextService next = NextService.of(List.of(oil(20000, TODAY.minusMonths(1))),
                List.of(), 21000, TODAY, pace).get(0);

        assertThat(next.estimatedDate()).isEqualTo(TODAY.plusDays(40));
    }

    @Test
    @DisplayName("지났거나 주행거리를 모르거나 하루 평균이 없으면 예상하지 않는다")
    void noEstimateWhenNotApplicable() {
        DrivingPace pace = new DrivingPace(6000, 60);

        assertThat(NextService.of(List.of(oil(20000, TODAY.minusMonths(1))), List.of(), 25000, TODAY, pace)
                .get(0).estimatedDate()).isNull();
        assertThat(NextService.of(List.of(oil(20000, TODAY.minusMonths(1))), List.of(), 21000, TODAY, null)
                .get(0).estimatedDate()).isNull();
        MaintenanceRecord unknownOdometer = new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, null, null, "KRW",
                null, TODAY.minusMonths(1));
        assertThat(NextService.of(List.of(unknownOdometer), List.of(), 21000, TODAY, pace)
                .get(0).estimatedDate()).isNull();
    }

    @Test
    @DisplayName("만든 종류는 종류마다 따로 묶여 그 종류의 주기로 계산되고, 기본 종류 뒤에 이름 순으로 온다")
    void customTypesUseTheirOwnInterval() {
        CustomServiceType dashcam = new CustomServiceType(null, "블랙박스 점검", null, 12);
        CustomServiceType belt = new CustomServiceType(null, "구동 벨트", 40000, null);
        MaintenanceRecord olderDashcam = new MaintenanceRecord(vehicle, ServiceType.OTHER, dashcam,
                null, null, "KRW", null, LocalDate.of(2025, 3, 1));
        MaintenanceRecord newerDashcam = new MaintenanceRecord(vehicle, ServiceType.OTHER, dashcam,
                null, null, "KRW", null, LocalDate.of(2026, 3, 1));
        MaintenanceRecord beltRecord = new MaintenanceRecord(vehicle, ServiceType.OTHER, belt,
                null, null, "KRW", 10000, LocalDate.of(2026, 1, 1));
        // 만든 종류 없는 기타는 기존처럼 따로
        MaintenanceRecord plainOther = new MaintenanceRecord(vehicle, ServiceType.OTHER,
                "경적 수리", null, "KRW", null, LocalDate.of(2026, 2, 1));
        List<MaintenanceRecord> records = List.of(olderDashcam, newerDashcam, beltRecord, plainOther,
                oil(20000, LocalDate.of(2026, 9, 1)));
        for (int i = 0; i < records.size(); i++) {
            ReflectionTestUtils.setField(records.get(i), "id", i + 10L);
        }

        List<NextService> all = compute(records, 21000);

        assertThat(all).extracting(next -> next.customType() == null ? next.type().name() : next.customType().getName())
                .containsExactly("ENGINE_OIL", "OTHER", "구동 벨트", "블랙박스 점검");
        assertThat(all.get(2).nextOdometer()).isEqualTo(50000);
        assertThat(all.get(2).type()).isEqualTo(ServiceType.OTHER);
        // 같은 종류 중 최신 기록에서 12개월
        assertThat(all.get(3).nextDate()).isEqualTo(LocalDate.of(2027, 3, 1));
        assertThat(all.get(3).customized()).isFalse();

        NextServiceResponse response = NextServiceResponse.from(all.get(3), 21000, TODAY);
        assertThat(response.customTypeName()).isEqualTo("블랙박스 점검");
        assertThat(response.defaultIntervalMonths()).isEqualTo(12);
        assertThat(response.defaultIntervalKm()).isNull();
    }

    @Test
    @DisplayName("만든 종류의 주기가 지나면 기본 종류와 같이 지남이다")
    void customTypeOverdue() {
        CustomServiceType dashcam = new CustomServiceType(null, "블랙박스 점검", null, 6);
        MaintenanceRecord record = new MaintenanceRecord(vehicle, ServiceType.OTHER, dashcam,
                null, null, "KRW", null, LocalDate.of(2026, 3, 1));
        ReflectionTestUtils.setField(record, "id", 1L);

        assertThat(compute(List.of(record), 20000)).singleElement()
                .satisfies(next -> assertThat(next.overdue()).isTrue());
    }

    @Test
    @DisplayName("저장 전(id 없음) 같은 날 두 기록은 먼저 온 것을 남긴다")
    void sameDayWithoutIdsKeepsFirst() {
        MaintenanceRecord first = record(ServiceType.ENGINE_OIL, 20000, LocalDate.of(2026, 9, 1), null);
        MaintenanceRecord second = record(ServiceType.ENGINE_OIL, 21000, LocalDate.of(2026, 9, 1), null);

        assertThat(compute(List.of(first, second), 21000)).singleElement()
                .satisfies(next -> assertThat(next.lastOdometer()).isEqualTo(20000));
        assertThat(compute(List.of(second, first), 21000)).singleElement()
                .satisfies(next -> assertThat(next.lastOdometer()).isEqualTo(21000));
    }

    @Test
    @DisplayName("남은 몫은 km·날짜 중 급한 쪽, 지났으면 음수")
    void remainingShareTakesUrgent() {
        // 5,000km 주기에 2,500km 남음(0.5), 6개월 주기에 한 달 남짓 남음
        NextService next = compute(List.of(oil(20000, LocalDate.of(2026, 4, 1))), 22500).get(0);
        double share = next.remainingShare(22500, TODAY);
        assertThat(share).isLessThan(0.5).isGreaterThan(0);

        assertThat(next.remainingShare(26000, TODAY)).isEqualTo(-0.2, org.assertj.core.data.Offset.offset(1e-9));
    }

    @Test
    @DisplayName("주기가 하나도 없으면 남은 몫은 가장 큰 값(맨 뒤로)")
    void remainingShareWithoutIntervals() {
        NextService none = new NextService(ServiceType.OTHER, 20000, null, TODAY, null, false, false,
                null, null, false, null, null, null, null);
        assertThat(none.remainingShare(20000, TODAY)).isEqualTo(Double.MAX_VALUE);

        // km 주기가 0 이면 나누지 않음
        NextService zeroKm = new NextService(ServiceType.OTHER, 20000, 20000, TODAY, null, false, false,
                0, null, true, 0, null, null, null);
        assertThat(zeroKm.remainingShare(20000, TODAY)).isEqualTo(Double.MAX_VALUE);
    }

    @Test
    @DisplayName("정비한 날과 다음 날짜가 같으면 날짜 몫은 계산하지 않는다(0 으로 나누지 않음)")
    void remainingShareSameDay() {
        NextService sameDay = new NextService(ServiceType.OTHER, null, null, TODAY, TODAY, true, false,
                null, 0, true, null, 0, null, null);
        assertThat(sameDay.remainingShare(0, TODAY)).isEqualTo(Double.MAX_VALUE);
    }

    @Test
    @DisplayName("차량별 주기 행은 두 칸이 모두 비어야 빈 행이다")
    void intervalIsEmpty() {
        assertThat(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, null, null).isEmpty()).isTrue();
        assertThat(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 7000, null).isEmpty()).isFalse();
        assertThat(new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, null, 6).isEmpty()).isFalse();
        ServiceInterval changed = new ServiceInterval(vehicle, ServiceType.ENGINE_OIL, 7000, 6);
        changed.change(null, null);
        assertThat(changed.isEmpty()).isTrue();
    }

    @Test
    @DisplayName("같은 날이면 넣은 순서와 무관하게 id 가 큰 쪽 — 큰 id 가 뒤에 와도")
    void sameDateLaterIdWinsInEitherOrder() {
        LocalDate day = LocalDate.of(2026, 9, 1);
        List<MaintenanceRecord> records = List.of(
                record(ServiceType.ENGINE_OIL, 29000, day, 3L),
                record(ServiceType.ENGINE_OIL, 30000, day, 5L));

        assertThat(compute(records, 31000)).singleElement()
                .satisfies(next -> assertThat(next.lastOdometer()).isEqualTo(30000));
    }

    @Test
    @DisplayName("같은 날 한쪽만 id 가 없으면 먼저 본 것을 남긴다 — 비교하다 터지지 않게")
    void sameDateOneIdMissingKeepsFirst() {
        LocalDate day = LocalDate.of(2026, 9, 1);
        MaintenanceRecord saved = record(ServiceType.ENGINE_OIL, 29000, day, 3L);
        MaintenanceRecord unsaved = record(ServiceType.ENGINE_OIL, 30000, day, null);

        assertThat(compute(List.of(saved, unsaved), 31000)).singleElement()
                .satisfies(next -> assertThat(next.lastOdometer()).isEqualTo(29000));
        assertThat(compute(List.of(unsaved, saved), 31000)).singleElement()
                .satisfies(next -> assertThat(next.lastOdometer()).isEqualTo(30000));
    }

    @Test
    @DisplayName("곧: 주행거리만 가까워도 곧 — 날짜는 멀어도")
    void dueSoonByDistanceOnly() {
        NextService next = compute(List.of(oil(20000, TODAY.minusMonths(1))), 24500).get(0);

        assertThat(next.dueSoon()).isTrue();
        assertThat(next.overdue()).isFalse();
    }

    @Test
    @DisplayName("곧은 다음 날짜 한 달 전부터 — 주기의 4/5 지점이 더 이르면 한 달 전이 이긴다")
    void dueSoonByDateWaitsForMonthWindow() {
        // 2026-04-30 정비 → 다음 10-30. 4/5 지점은 09-23, 한 달 전은 09-30. 오늘(09-25)은 아직
        NextService next = compute(List.of(oil(20000, LocalDate.of(2026, 4, 30))), 20000).get(0);

        assertThat(next.dueSoon()).isFalse();
    }

    @Test
    @DisplayName("그때 주행거리를 모르면 남은 몫은 날짜로만 — km 주기가 있어도 나누지 않는다")
    void remainingShareWithoutOdometerUsesDate() {
        MaintenanceRecord unknown = new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, null, 80000, "KRW", null,
                TODAY.minusMonths(3));
        ReflectionTestUtils.setField(unknown, "id", 1L);
        NextService next = compute(List.of(unknown), 30000).get(0);

        assertThat(next.remainingShare(30000, TODAY)).isBetween(0.4, 0.6);
    }
}
