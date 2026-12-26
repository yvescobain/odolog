package com.odolog.app.vehicle.domain;

import com.odolog.app.common.domain.BaseTimeEntity;
import com.odolog.app.common.domain.PublicId;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.user.domain.User;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import org.hibernate.annotations.ColumnDefault;

import java.util.Locale;

@Entity
@Table(
        name = "vehicles",
        uniqueConstraints = {
                @UniqueConstraint(
                        name = "uk_vehicles_user_plate_number",
                        columnNames = {"user_id", "plate_number"}),
                @UniqueConstraint(
                        name = "uk_vehicles_public_id",
                        columnNames = "public_id")
        }
)
public class Vehicle extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** URL·API 용 공개 id(규칙 9-1) */
    @Column(name = "public_id", nullable = false, updatable = false, length = PublicId.LENGTH,
            columnDefinition = PublicId.COLUMN_DEFINITION)
    private String publicId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(
            name = "user_id",
            nullable = false,
            foreignKey = @ForeignKey(name = "fk_vehicles_user")
    )
    private User owner;

    @Column(name = "plate_number", nullable = false, length = 20)
    private String plateNumber;

    @Column(nullable = false, length = 50)
    private String manufacturer;

    @Column(name = "model_name", nullable = false, length = 100)
    private String modelName;

    @Column(name = "model_year")
    private Integer modelYear;

    @Column(nullable = false)
    private int odometer;

    /** 동력. 받는 기록(주유·충전)을 정함. 기존 차량은 연료 */
    @Convert(converter = Powertrain.Converter.class)
    @ColumnDefault("'COMBUSTION'")
    @Column(nullable = false, length = 20)
    private Powertrain powertrain = Powertrain.COMBUSTION;

    /** 새 주유 기록의 기본 유종. 모르거나 전기차면 null */
    @Convert(converter = FuelType.Converter.class)
    @Column(name = "fuel_type", length = 20)
    private FuelType fuelType;

    /** 차체 색의 이름. 모르거나 직접 고른 색이 있으면 null */
    @Convert(converter = VehicleColor.Converter.class)
    @Column(length = 10)
    private VehicleColor color;

    /** 색상판에서 직접 고른 색(#RRGGBB, 대문자). color 와 둘 중 하나만 */
    @Column(name = "custom_color", length = 7)
    private String customColor;

    /** 직접 고른 차 종류. null 이면 화면이 모델명으로 짐작 */
    @Convert(converter = BodyType.Converter.class)
    @Column(name = "body_type", length = 20)
    private BodyType bodyType;

    /** 내 차 사진의 공개 id. 내용은 photo 기능의 표에. 없으면 null(화면이 3D 그림) */
    @Column(name = "photo_id", length = PublicId.LENGTH, columnDefinition = PublicId.COLUMN_DEFINITION)
    private String photoId;

    /**
     * 낙관적 잠금. 행 전체를 다시 쓰므로 동시 수정 시 늦게 커밋한 쪽이 올라간 주행거리를 되돌림
     * 기본값 0 은 스키마(V1)와 맞춤
     */
    @Version
    @ColumnDefault("0")
    @Column(nullable = false)
    private long version;

    protected Vehicle() {
    }

    public Vehicle(User owner, String plateNumber, String manufacturer, String modelName, Integer modelYear) {
        this.publicId = PublicId.generate();
        this.owner = owner;
        this.plateNumber = plateNumber;
        this.manufacturer = manufacturer;
        this.modelName = modelName;
        this.modelYear = modelYear;
        this.odometer = 0;
    }

    /** 사용자가 직접 고치는 값. 감소 시 409 */
    public void updateOdometer(int odometer) {
        if (odometer < this.odometer) {
            throw new ConflictException(ErrorCode.ODOMETER_DECREASE, "주행거리는 줄어들 수 없습니다.");
        }
        this.odometer = odometer;
    }

    /**
     * 정정. 감소도 반영
     * 자릿수 오타용. force 로만 도달
     */
    public void correctOdometer(int odometer) {
        this.odometer = odometer;
    }

    /**
     * 기록에 따라 올리기. 작으면 무시
     * 과거 기록 입력은 정상 사용이라 예외 없음
     */
    public void liftOdometerTo(int odometer) {
        if (odometer > this.odometer) {
            this.odometer = odometer;
        }
    }

    // 번호판 중복 검사는 서비스 담당
    public void changePlateNumber(String plateNumber) {
        this.plateNumber = plateNumber;
    }

    public void changeManufacturer(String manufacturer) {
        this.manufacturer = manufacturer;
    }

    public void changeModelName(String modelName) {
        this.modelName = modelName;
    }

    public void changeModelYear(Integer modelYear) {
        this.modelYear = modelYear;
    }

    /** 바꿔도 이미 적은 기록은 그대로. 새 기록의 종류만 달라짐. 전기차가 되면 유종도 비움 */
    public void changePowertrain(Powertrain powertrain) {
        this.powertrain = powertrain;
        if (powertrain == Powertrain.ELECTRIC) {
            this.fuelType = null;
        }
    }

    /** null 이면 모름. 바꿔도 이미 적은 기록의 유종은 그대로. 전기차인지는 서비스가 확인 */
    public void changeFuelType(FuelType fuelType) {
        this.fuelType = fuelType;
    }

    public FuelType getFuelType() {
        return fuelType;
    }

    public Powertrain getPowertrain() {
        return powertrain;
    }

    /** null 이면 색 없음(모노톤). 직접 고른 색도 비움 */
    public void changeColor(VehicleColor color) {
        this.color = color;
        this.customColor = null;
    }

    /** #RRGGBB. 이름 색은 비움. 대문자로 맞춰 같은 색이 두 모양으로 남지 않게 */
    public void changeCustomColor(String customColor) {
        this.customColor = customColor.toUpperCase(Locale.ROOT);
        this.color = null;
    }

    /** null 이면 모델명으로 짐작 */
    public void changeBodyType(BodyType bodyType) {
        this.bodyType = bodyType;
    }

    /** 사진을 올리고 지우는 쪽(photo)만 부름. null 이면 사진 없음 */
    public void changePhotoId(String photoId) {
        this.photoId = photoId;
    }

    public String getPhotoId() {
        return photoId;
    }

    public BodyType getBodyType() {
        return bodyType;
    }

    public Long getId() {
        return id;
    }

    public String getPublicId() {
        return publicId;
    }

    public User getOwner() {
        return owner;
    }

    public String getPlateNumber() {
        return plateNumber;
    }

    public String getManufacturer() {
        return manufacturer;
    }

    public String getModelName() {
        return modelName;
    }

    public Integer getModelYear() {
        return modelYear;
    }

    public int getOdometer() {
        return odometer;
    }

    public VehicleColor getColor() {
        return color;
    }

    public String getCustomColor() {
        return customColor;
    }

}
