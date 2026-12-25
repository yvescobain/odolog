package com.odolog.app.maintenance.domain;

import com.odolog.app.common.domain.BaseTimeEntity;
import com.odolog.app.common.domain.IdempotencyKey;
import com.odolog.app.common.domain.PublicId;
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
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;

@Entity
@Table(
        name = "maintenance_records",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_maintenance_records_public_id", columnNames = "public_id"),
                @UniqueConstraint(name = "uk_maintenance_records_client_key", columnNames = {"client_key", "vehicle_id"})
        })
public class MaintenanceRecord extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** URL·API 용 공개 id(규칙 9-1) */
    @Column(name = "public_id", nullable = false, updatable = false, length = PublicId.LENGTH,
            columnDefinition = PublicId.COLUMN_DEFINITION)
    private String publicId;

    /** 화면이 붙인 번호. 다시 보낸 요청을 알아보는 용도라 응답·내보내기에 싣지 않음 */
    @Column(name = IdempotencyKey.COLUMN, updatable = false, length = IdempotencyKey.LENGTH)
    private String clientKey;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(
            name = "vehicle_id",
            nullable = false,
            foreignKey = @ForeignKey(name = "fk_maintenance_records_vehicle")
    )
    private Vehicle vehicle;

    // @JdbcTypeCode(VARCHAR) 필수. 없으면 Hibernate 가 MariaDB 네이티브 enum 컬럼을 기대해 validate 가 어긋남
    // 네이티브 enum 은 종류를 더할 때마다 컬럼 정의도 바꿔야 함
    // length 30: 최장 이름 TRANSMISSION_FLUID(18자) 기준 여유
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 30)
    private ServiceType type;

    /** 사용자가 만든 종류. 있으면 type 은 OTHER. 없을 수 있어 optional */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(
            name = "custom_type_id",
            foreignKey = @ForeignKey(name = "fk_maintenance_records_custom_type"))
    private CustomServiceType customType;

    @Column(length = DESCRIPTION_LENGTH)
    private String description;

    static final int DESCRIPTION_LENGTH = 255;

    /**
     * 통화의 최소 단위(원·센트)
     * 비울 수 있음. 타던 차를 등록하며 "언제 갈았는지만 기억" 하는 경우. 0 은 "0원" 이라는 다른 뜻
     */
    @Column
    private Integer cost;

    /** ISO 4217. 기록마다 저장, 사용자 설정을 바꿔도 옛 기록의 뜻 유지 */
    @ColumnDefault("'KRW'")
    @Column(nullable = false, length = 3)
    private String currency;

    /** 비울 수 있음. 비면 다음 정비는 날짜 기준만 */
    @Column(name = "service_odometer")
    private Integer serviceOdometer;

    @Column(name = "service_date", nullable = false)
    private LocalDate serviceDate;

    protected MaintenanceRecord() {
    }

    public MaintenanceRecord(Vehicle vehicle, ServiceType type, String description,
                              Integer cost, String currency, Integer serviceOdometer, LocalDate serviceDate) {
        this(vehicle, type, null, description, cost, currency, serviceOdometer, serviceDate);
    }

    /** customType 이 있으면 type 은 OTHER 로 고정 */
    public MaintenanceRecord(Vehicle vehicle, ServiceType type, CustomServiceType customType, String description,
                              Integer cost, String currency, Integer serviceOdometer, LocalDate serviceDate) {
        this.publicId = PublicId.generate();
        this.customType = customType;
        this.vehicle = vehicle;
        this.type = customType == null ? type : ServiceType.OTHER;
        this.description = description;
        this.cost = cost;
        this.currency = currency;
        this.serviceOdometer = serviceOdometer;
        this.serviceDate = serviceDate;
    }

    public String getPublicId() {
        return publicId;
    }

    /** 저장 전에만. 번호는 만든 뒤 바뀌지 않음 */
    public void identifyBy(String clientKey) {
        this.clientKey = clientKey;
    }

    public Long getId() {
        return id;
    }

    public Vehicle getVehicle() {
        return vehicle;
    }

    public String getCurrency() {
        return currency;
    }

    public ServiceType getType() {
        return type;
    }

    /** 없으면 null */
    public CustomServiceType getCustomType() {
        return customType;
    }

    public String getDescription() {
        return description;
    }

    public Integer getCost() {
        return cost;
    }

    /** 합계용 금액. 안 적은 기록은 0. 한 건 표시에는 getCost() 의 null 그대로 */
    public int costOrZero() {
        return cost == null ? 0 : cost;
    }

    public Integer getServiceOdometer() {
        return serviceOdometer;
    }

    public LocalDate getServiceDate() {
        return serviceDate;
    }

    /** 종류와 만든 종류는 함께 바뀜. customType 이 있으면 OTHER */
    public void changeType(ServiceType type, CustomServiceType customType) {
        this.customType = customType;
        this.type = customType == null ? type : ServiceType.OTHER;
    }

    /** 만든 종류를 지울 때. 기록은 기타로 남고 이름은 설명에 옮김(설명 칸 길이 안에서) */
    public void detachCustomType() {
        if (customType == null) {
            return;
        }
        description = describedWith(customType.getName(), description);
        customType = null;
    }

    /** 종류 이름을 설명 앞에. 설명 칸 길이를 넘으면 설명 그대로. 지울 때·가져오기에서 종류를 못 찾았을 때 */
    public static String describedWith(String name, String description) {
        if (description == null) {
            return name;
        }
        if (name.length() + 3 + description.length() <= DESCRIPTION_LENGTH) {
            return name + " · " + description;
        }
        return description;
    }

    public void changeDescription(String description) {
        this.description = description;
    }

    /** 비어 있던 비용을 처음 채우면 지금 통화로. 지킬 옛 금액이 없어 옛 통화에 묶일 이유가 없음 */
    public void changeCost(Integer cost, String currentCurrency) {
        if (this.cost == null && cost != null) {
            this.currency = currentCurrency;
        }
        this.cost = cost;
    }

    public void changeServiceOdometer(Integer serviceOdometer) {
        this.serviceOdometer = serviceOdometer;
    }

    public void changeServiceDate(LocalDate serviceDate) {
        this.serviceDate = serviceDate;
    }
}
