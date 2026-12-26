package com.odolog.app.user.domain;

import com.odolog.app.common.domain.BaseTimeEntity;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.validation.CurrencyCode;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.ColumnDefault;

import java.time.LocalDate;
import java.time.ZoneId;

@Entity
@Table(
        name = "users",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_users_email", columnNames = "email"),
                @UniqueConstraint(name = "uk_users_reminder_token", columnNames = "reminder_token")
        }
)
public class User extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String email;

    @Column(nullable = false, length = 255)
    private String password;

    /** 사용자가 정한 비밀번호인지. 카카오로만 가입했으면 false */
    @ColumnDefault("true")
    @Column(name = "password_set", nullable = false)
    private boolean passwordSet = true;

    @Column(nullable = false, length = 30)
    private String nickname;

    // 기존 행은 @ColumnDefault 로, 새 객체는 필드 초기값으로 채움
    // @Enumerated 대신 @Convert. @Enumerated 는 CHECK(값 목록)를 붙이고 ddl-auto 는 그 목록을 갱신하지 않음
    @Convert(converter = Language.Converter.class)
    @ColumnDefault("'KO'")
    @Column(nullable = false, length = 10)
    private Language language = Language.KO;

    /** IANA 이름(Asia/Seoul). "오늘" 판정 기준 */
    @ColumnDefault("'Asia/Seoul'")
    @Column(name = "time_zone", nullable = false, length = 64)
    private String timeZone = "Asia/Seoul";

    /** ISO 4217 코드(KRW) */
    @ColumnDefault("'KRW'")
    @Column(nullable = false, length = 3)
    private String currency = "KRW";

    @Convert(converter = UnitSystem.Converter.class)
    @ColumnDefault("'KM_PER_L'")
    @Column(name = "unit_system", nullable = false, length = 20)
    private UnitSystem unitSystem = UnitSystem.KM_PER_L;

    /** 주 1회 정비 알림 메일. 기본은 끔 */
    @ColumnDefault("false")
    @Column(name = "reminder_email", nullable = false)
    private boolean reminderEmail = false;

    /** 메일의 수신 거부 링크(로그인 불필요). 알림을 끄는 일만 하므로 해시하지 않음. 처음 켤 때 만들고 유지 */
    @Column(name = "reminder_token", length = 43)
    private String reminderToken;

    /** 마지막으로 알림을 확인한 날(사용자 시간대). 같은 주에 두 번 보내지 않게 */
    @Column(name = "reminder_sent_on")
    private LocalDate reminderSentOn;

    @Convert(converter = CompanionShape.Converter.class)
    @ColumnDefault("'DROP'")
    @Column(name = "companion_shape", nullable = false, length = 20)
    private CompanionShape companionShape = CompanionShape.DROP;

    @Convert(converter = CompanionColor.Converter.class)
    @ColumnDefault("'AUTO'")
    @Column(name = "companion_color", nullable = false, length = 20)
    private CompanionColor companionColor = CompanionColor.AUTO;

    protected User() {
    }

    public User(String email, String password, String nickname) {
        this.email = email;
        this.password = password;
        this.nickname = nickname;
    }

    public Long getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getPassword() {
        return password;
    }

    public boolean isPasswordSet() {
        return passwordSet;
    }

    public String getNickname() {
        return nickname;
    }

    public Language getLanguage() {
        return language;
    }

    public String getTimeZone() {
        return timeZone;
    }

    public String getCurrency() {
        return currency;
    }

    public UnitSystem getUnitSystem() {
        return unitSystem;
    }

    public boolean isReminderEmail() {
        return reminderEmail;
    }

    public String getReminderToken() {
        return reminderToken;
    }

    public LocalDate getReminderSentOn() {
        return reminderSentOn;
    }

    public CompanionShape getCompanionShape() {
        return companionShape;
    }

    public CompanionColor getCompanionColor() {
        return companionColor;
    }

    public void changeCompanionShape(CompanionShape shape) {
        this.companionShape = shape;
    }

    public void changeCompanionColor(CompanionColor color) {
        this.companionColor = color;
    }

    /** 켜기. 수신 거부 토큰은 처음 켤 때만 받음(이미 보낸 메일의 링크가 계속 듣게) */
    public void turnOnReminderEmail(String newToken) {
        this.reminderEmail = true;
        if (this.reminderToken == null) {
            this.reminderToken = newToken;
        }
    }

    public void turnOffReminderEmail() {
        this.reminderEmail = false;
    }

    /** 새 주소로 보낸 링크를 연 뒤에만(EmailChangeService). 형식 검증은 요청 DTO */
    public void changeEmail(String email) {
        this.email = email;
    }

    public void changeNickname(String nickname) {
        this.nickname = nickname;
    }

    public void changeLanguage(Language language) {
        this.language = language;
    }

    /**
     * JDK 의 지역 이름 목록만 허용. +09:00 같은 오프셋 표기는 서머타임 미반영이라 거절
     * UTC·Etc/GMT±N 은 목록에 있어 통과. 브라우저가 실제로 보고하는 값이라 막지 않음
     */
    public void changeTimeZone(String timeZone) {
        if (!ZoneId.getAvailableZoneIds().contains(timeZone)) {
            throw new InvalidRequestException(ErrorCode.UNSUPPORTED_TIME_ZONE,
                    "지원하지 않는 시간대입니다: " + timeZone, "timeZone");
        }
        this.timeZone = timeZone;
    }

    /**
     * 가입 때 기기가 보고한 시간대. 모르는 값이면 언어로 정한 기본값
     * 가입 화면에는 시간대 칸이 없어 거절하면 고칠 길이 없음. 언어를 먼저 정한 뒤에 부를 것
     */
    public void startWithTimeZone(String reported) {
        if (ZoneId.getAvailableZoneIds().contains(reported)) {
            this.timeZone = reported;
            return;
        }
        this.timeZone = language == Language.KO ? "Asia/Seoul" : "UTC";
    }

    public void changeCurrency(String currency) {
        if (!CurrencyCode.isKnown(currency)) {
            throw new InvalidRequestException(ErrorCode.UNSUPPORTED_CURRENCY,
                    "지원하지 않는 통화입니다: " + currency, "currency");
        }
        this.currency = currency;
    }

    public void changeUnitSystem(UnitSystem unitSystem) {
        this.unitSystem = unitSystem;
    }

    /** 암호화된 문자열만 받음. 엔티티의 스프링 시큐리티 의존 방지 */
    public void changePassword(String encodedPassword) {
        this.password = encodedPassword;
        this.passwordSet = true;
    }

    /** 카카오 가입. 아무도 모르는 값의 해시라 정한 비밀번호로 치지 않음 */
    public void useUnknownPassword(String encodedPassword) {
        this.password = encodedPassword;
        this.passwordSet = false;
    }
}
