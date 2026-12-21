package com.odolog.app.maintenance.domain;

import com.odolog.app.vehicle.domain.DrivingPace;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 다음 정비 시점과 지남 판정. 차량 상세·홈 요약 공용
 *
 * @param overdue    주행거리·날짜 중 하나라도 지남
 * @param dueSoon    아직 안 지났지만 곧(1,000km 또는 1개월 안, 단 주기의 마지막 1/5 을 넘지 않음). 지난 것에는 붙지 않음
 * @param intervalKm 실제 적용 주기. 차량별 설정 우선, 없으면 ServiceType 기본값
 * @param customized 기본값 덮어씀 여부
 * @param customIntervalKm     차량별로 직접 정한 km 주기. 기본값을 쓰면 null
 * @param customIntervalMonths 차량별로 직접 정한 개월 주기. 기본값을 쓰면 null
 * @param estimatedDate 주행거리 기준에 닿을 예상 날. 하루 평균으로 계산, 날짜 기준보다 이를 때만. 판정에는 안 씀
 * @param customType    사용자가 만든 종류. 있으면 type 은 OTHER, 주기는 이 종류의 것
 */
public record NextService(
        ServiceType type,
        Integer lastOdometer,
        Integer nextOdometer,
        LocalDate lastDate,
        LocalDate nextDate,
        boolean overdue,
        boolean dueSoon,
        Integer intervalKm,
        Integer intervalMonths,
        boolean customized,
        Integer customIntervalKm,
        Integer customIntervalMonths,
        LocalDate estimatedDate,
        CustomServiceType customType
) {

    /** 예상 날짜 없이. 지남·곧 수만 필요한 차량 목록용 */
    public static List<NextService> of(List<MaintenanceRecord> records,
                                       List<ServiceInterval> overrides,
                                       int currentOdometer, LocalDate today) {
        return of(records, overrides, currentOdometer, today, null);
    }

    /**
     * 종류별 다음 정비 시점. 이력 있는 종류만, 지난 것 먼저
     *
     * @param records         한 차량의 정비 이력(정렬 무관)
     * @param currentOdometer 그 차량의 현재 주행거리
     * @param today           오늘. 테스트 고정용으로 밖에서 주입
     * @param pace            하루 평균 주행거리. 모르면 null
     */
    public static List<NextService> of(List<MaintenanceRecord> records,
                                       List<ServiceInterval> overrides,
                                       int currentOdometer, LocalDate today, DrivingPace pace) {

        Map<ServiceType, MaintenanceRecord> latest = new EnumMap<>(ServiceType.class);
        // 만든 종류는 따로 묶음. 공개 id 로(프록시도 같은 값), 이름 순
        Map<String, MaintenanceRecord> latestCustom = new HashMap<>();
        for (MaintenanceRecord record : records) {
            if (record.getCustomType() == null) {
                latest.merge(record.getType(), record, NextService::newerOf);
            } else {
                latestCustom.merge(record.getCustomType().getPublicId(), record, NextService::newerOf);
            }
        }

        Map<ServiceType, ServiceInterval> custom = new EnumMap<>(ServiceType.class);
        for (ServiceInterval override : overrides) {
            custom.put(override.getType(), override);
        }

        List<NextService> results = new ArrayList<>(latest.size());
        // enum 선언 순서 위에 지남 여부로 안정 정렬
        for (ServiceType type : ServiceType.values()) {
            MaintenanceRecord record = latest.get(type);
            if (record != null) {
                results.add(from(type, record, custom.get(type), currentOdometer, today, pace));
            }
        }
        latestCustom.values().stream()
                .sorted(Comparator.comparing(record -> record.getCustomType().getName()))
                .forEach(record -> results.add(from(ServiceType.OTHER, record, null, currentOdometer, today, pace)));

        // 지난 것 → 곧 → 나머지. 이 목록은 "뭘 해야 하나" 를 보는 자리
        // 지남·곧 안에서는 급한 순. 나머지는 선언 순서 그대로
        Comparator<NextService> byGroup =
                Comparator.comparing(NextService::overdue).thenComparing(NextService::dueSoon).reversed();
        results.sort(byGroup.thenComparingDouble(next ->
                next.overdue() || next.dueSoon() ? next.remainingShare(currentOdometer, today) : 0));

        return results;
    }

    /** "곧" 의 기준. 엔진오일(5,000km·6개월)이면 4,000km·5개월째부터 */
    public static final int SOON_KM = 1_000;
    public static final int SOON_MONTHS = 1;

    /** 곧 범위의 상한. 주기의 1/5. 기본 주기(최소 5,000km·6개월)에서는 위 두 값이 그대로 쓰임 */
    static final int SOON_SHARE_DENOMINATOR = 5;

    /** 지난·곧 정비 수. 차량 목록·홈 요약 공용 */
    public record Counts(int overdue, int dueSoon) {
    }

    public static Counts count(List<MaintenanceRecord> records, List<ServiceInterval> overrides,
                               int currentOdometer, LocalDate today) {
        List<NextService> all = of(records, overrides, currentOdometer, today);
        return new Counts(
                (int) all.stream().filter(NextService::overdue).count(),
                (int) all.stream().filter(NextService::dueSoon).count());
    }

    /** 같은 종류 중 최신 하나. 날짜가 같으면 id 가 큰 쪽 */
    private static MaintenanceRecord newerOf(MaintenanceRecord kept, MaintenanceRecord candidate) {
        int byDate = candidate.getServiceDate().compareTo(kept.getServiceDate());
        if (byDate != 0) {
            return byDate > 0 ? candidate : kept;
        }

        return candidate.getId() != null && kept.getId() != null && candidate.getId() > kept.getId()
                ? candidate : kept;
    }

    private static NextService from(ServiceType type, MaintenanceRecord record,
                                    ServiceInterval override, int currentOdometer, LocalDate today,
                                    DrivingPace pace) {

        // km·개월 개별 덮어쓰기. 만든 종류는 그 종류의 주기(차량별 덮어쓰기 없음)
        CustomServiceType customType = record.getCustomType();
        Integer customKm = override == null ? null : override.getIntervalKm();
        Integer customMonths = override == null ? null : override.getIntervalMonths();
        Integer intervalKm = customKm != null ? customKm : defaultKm(type, customType);
        Integer intervalMonths = customMonths != null ? customMonths : defaultMonths(type, customType);

        // 주행거리를 모르는 기록은 날짜 기준만
        Integer nextOdometer = (intervalKm == null || record.getServiceOdometer() == null)
                ? null : record.getServiceOdometer() + intervalKm;
        LocalDate nextDate = (intervalMonths == null) ? null
                : record.getServiceDate().plusMonths(intervalMonths);

        // 딱 그 값·그 날도 지남
        boolean overdue = (nextOdometer != null && currentOdometer >= nextOdometer)
                || (nextDate != null && !today.isBefore(nextDate));

        // 지난 것은 곧이 아님. 경계는 지남과 같이 딱 그 값·그 날 포함
        // 범위는 주기의 마지막 1/5 을 넘지 않음. 짧은 주기도 정비 직후부터 곧이 되지 않게
        boolean dueSoon = !overdue
                && ((nextOdometer != null && currentOdometer >= soonFromOdometer(record.getServiceOdometer(), intervalKm))
                || (nextDate != null && !today.isBefore(soonFromDate(record.getServiceDate(), nextDate))));

        // 날짜 기준이 먼저 오면 예상은 군더더기
        LocalDate estimatedDate = (overdue || pace == null || nextOdometer == null) ? null
                : pace.dateAfter(nextOdometer - currentOdometer, today);
        if (estimatedDate != null && nextDate != null && !estimatedDate.isBefore(nextDate)) {
            estimatedDate = null;
        }

        return new NextService(type, record.getServiceOdometer(), nextOdometer,
                record.getServiceDate(), nextDate, overdue, dueSoon,
                intervalKm, intervalMonths, override != null, customKm, customMonths, estimatedDate, customType);
    }

    /** 기본 주기. 편집 폼이 "비우면 쓰일 값" 으로 보여 줌 */
    public Integer defaultIntervalKm() {
        return defaultKm(type, customType);
    }

    public Integer defaultIntervalMonths() {
        return defaultMonths(type, customType);
    }

    private static Integer defaultKm(ServiceType type, CustomServiceType customType) {
        return customType != null ? customType.getIntervalKm() : type.getRecommendedIntervalKm();
    }

    private static Integer defaultMonths(ServiceType type, CustomServiceType customType) {
        return customType != null ? customType.getIntervalMonths() : type.getRecommendedIntervalMonths();
    }

    /** 다음 주행거리까지 남은 km. 지났으면 음수, 주행거리 기준이 없으면 null. 홈과 차량 상세가 같은 값 */
    public Integer remainingKm(int currentOdometer) {
        return nextOdometer == null ? null : nextOdometer - currentOdometer;
    }

    /** 다음 날짜까지 남은 날. 지났으면 음수, 날짜 기준이 없으면 null */
    public Integer remainingDays(LocalDate today) {
        return nextDate == null ? null : (int) ChronoUnit.DAYS.between(today, nextDate);
    }

    /** 주기 중 남은 몫. 지났으면 음수, 작을수록 급함. km·날짜 중 급한 쪽. 홈이 여러 차량을 섞어 줄 세울 때도 씀 */
    public double remainingShare(int currentOdometer, LocalDate today) {
        double share = Double.MAX_VALUE;
        if (nextOdometer != null && intervalKm != null && intervalKm > 0) {
            share = (double) (nextOdometer - currentOdometer) / intervalKm;
        }
        if (nextDate != null) {
            long total = ChronoUnit.DAYS.between(lastDate, nextDate);
            if (total > 0) {
                share = Math.min(share, (double) ChronoUnit.DAYS.between(today, nextDate) / total);
            }
        }
        return share;
    }

    /** 곧이 켜지는 주행거리. 다음 시점 SOON_KM 전, 단 주기의 4/5 지점보다 이르지 않게 */
    private static int soonFromOdometer(int serviceOdometer, int intervalKm) {
        int nextOdometer = serviceOdometer + intervalKm;
        return Math.max(nextOdometer - SOON_KM, serviceOdometer + intervalKm * (SOON_SHARE_DENOMINATOR - 1) / SOON_SHARE_DENOMINATOR);
    }

    /** 곧이 켜지는 날. 다음 날짜 SOON_MONTHS 전, 단 주기의 4/5 지점보다 이르지 않게 */
    private static LocalDate soonFromDate(LocalDate serviceDate, LocalDate nextDate) {
        long days = ChronoUnit.DAYS.between(serviceDate, nextDate);
        LocalDate shareStart = serviceDate.plusDays(days * (SOON_SHARE_DENOMINATOR - 1) / SOON_SHARE_DENOMINATOR);
        LocalDate windowStart = nextDate.minusMonths(SOON_MONTHS);
        return shareStart.isAfter(windowStart) ? shareStart : windowStart;
    }
}
