package com.odolog.app.renewal.domain;

import com.odolog.app.common.domain.BaseTimeEntity;
import com.odolog.app.common.domain.PublicId;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.common.validation.InputText;
import com.odolog.app.vehicle.domain.Vehicle;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** 마감일이 돌아오는 일(정기검사·보험 만기·자동차세). 했음을 누르면 다음 마감으로 넘어감 */
@Entity
@Table(
        name = "renewals",
        uniqueConstraints = @UniqueConstraint(name = "uk_renewals_public_id", columnNames = "public_id"))
public class Renewal extends BaseTimeEntity {

    /** 곧의 기준. 정비의 곧과 같은 한 달 */
    public static final int SOON_MONTHS = 1;

    /** 곧 범위의 상한. 주기의 1/5. 매달 돌아오는 일이 늘 곧이 되지 않게 */
    static final int SOON_SHARE_DENOMINATOR = 5;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** URL·API 용 공개 id(규칙 9-1) */
    @Column(name = "public_id", nullable = false, updatable = false, length = PublicId.LENGTH,
            columnDefinition = PublicId.COLUMN_DEFINITION)
    private String publicId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(
            name = "vehicle_id",
            nullable = false,
            foreignKey = @ForeignKey(name = "fk_renewals_vehicle")
    )
    private Vehicle vehicle;

    // VARCHAR 매핑. 네이티브 enum 컬럼이면 종류를 더할 때마다 컬럼 정의 변경
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private RenewalKind kind;

    /** 직접 붙인 이름. 기타는 필수, 나머지는 없으면 null */
    @Column(length = 50)
    private String name;

    @Column(name = "due_date", nullable = false)
    private LocalDate dueDate;

    /** 반복 개월. null 이면 한 번뿐 */
    @Column(name = "repeat_months")
    private Integer repeatMonths;

    protected Renewal() {
    }

    public Renewal(Vehicle vehicle, RenewalKind kind, String name, LocalDate dueDate, Integer repeatMonths) {
        this.publicId = PublicId.generate();
        this.vehicle = vehicle;
        this.kind = kind;
        this.name = name;
        this.dueDate = dueDate;
        this.repeatMonths = repeatMonths;
    }

    public Long getId() {
        return id;
    }

    public String getPublicId() {
        return publicId;
    }

    public Vehicle getVehicle() {
        return vehicle;
    }

    public RenewalKind getKind() {
        return kind;
    }

    public String getName() {
        return name;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public Integer getRepeatMonths() {
        return repeatMonths;
    }

    public boolean repeats() {
        return repeatMonths != null;
    }

    /** 전체 교체. 칸 넷을 늘 함께 받음 */
    public void change(RenewalKind kind, String name, LocalDate dueDate, Integer repeatMonths) {
        this.kind = kind;
        this.name = name;
        this.dueDate = dueDate;
        this.repeatMonths = repeatMonths;
    }

    /** 마감일 다음 날부터 지남. 마감일 당일은 아직 유효(보험 만기일까지 보장) */
    public boolean isOverdue(LocalDate today) {
        return today.isAfter(dueDate);
    }

    /** 안 지났고 한 달 안. 단 주기의 마지막 1/5 을 넘지 않음 */
    public boolean isDueSoon(LocalDate today) {
        return !isOverdue(today) && !today.isBefore(soonFrom());
    }

    /** 마감일까지 남은 날. 지났으면 음수 */
    public int remainingDays(LocalDate today) {
        return (int) ChronoUnit.DAYS.between(today, dueDate);
    }

    /**
     * 했음. 반복 개월만큼 넘기되 오늘 이후가 될 때까지
     * 원래 마감일에서 배수로 더함. 한 달씩 이어 더하면 31일이 28일로 줄어든 채 남음
     */
    public void complete(LocalDate today) {
        if (repeatMonths == null) {
            throw new IllegalStateException("한 번뿐인 일은 했음 대신 삭제");
        }
        LocalDate base = dueDate;
        long times = 1;
        LocalDate next = base.plusMonths(repeatMonths);
        while (!next.isAfter(today)) {
            times++;
            next = base.plusMonths(repeatMonths * times);
        }
        this.dueDate = next;
    }

    /** 이름 정리. 기타는 필수(보이는 글자가 없으면 400), 나머지는 비면 null. 등록·수정·가져오기 공용 */
    public static String cleanName(RenewalKind kind, String name) {
        if (kind != RenewalKind.OTHER) {
            return InputText.optional(name);
        }
        // required 는 null 을 그대로 돌려줌(빈 문자열은 required 가 400). 안 보낸 이름도 여기서 막음
        String cleaned = InputText.required(name, "name");
        if (cleaned == null) {
            throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED, "name: 기타는 이름이 필요합니다.", "name");
        }
        return cleaned;
    }

    /** 마감일 범위. 1900년 ~ 오늘에서 30년 뒤. 지난 마감도 받음(밀린 검사를 적는 경우) */
    public static void rejectOutOfRange(LocalDate today, LocalDate dueDate, String field) {
        if (dueDate.isBefore(InputLimits.MIN_RECORD_DATE)
                || dueDate.isAfter(today.plusYears(InputLimits.MAX_DUE_YEARS_AHEAD))) {
            throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED,
                    field + ": " + InputLimits.MIN_RECORD_DATE.getYear() + "년부터 "
                            + InputLimits.MAX_DUE_YEARS_AHEAD + "년 뒤까지의 날짜만 입력할 수 있습니다.", field);
        }
    }

    private LocalDate soonFrom() {
        LocalDate window = dueDate.minusMonths(SOON_MONTHS);
        if (repeatMonths == null) {
            return window;
        }
        long periodDays = ChronoUnit.DAYS.between(dueDate.minusMonths(repeatMonths), dueDate);
        LocalDate share = dueDate.minusDays(periodDays / SOON_SHARE_DENOMINATOR);
        return share.isAfter(window) ? share : window;
    }
}
