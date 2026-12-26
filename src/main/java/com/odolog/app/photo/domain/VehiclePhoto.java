package com.odolog.app.photo.domain;

import com.odolog.app.common.domain.BaseTimeEntity;
import com.odolog.app.common.domain.PublicId;
import com.odolog.app.vehicle.domain.Vehicle;
import jakarta.persistence.Column;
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
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/**
 * 내 차 사진(JPEG). 차 한 대에 한 장은 유니크 제약이 지킴
 * 바꾸면 지우고 새로 만듦. 공개 id 가 달라져야 화면이 받아 둔 옛 사진을 쓰지 않음
 * 차량이 지워지면 DB 가 함께 지움(ON DELETE CASCADE)
 */
@Entity
@Table(
        name = "vehicle_photos",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_vehicle_photos_public_id", columnNames = "public_id"),
                @UniqueConstraint(name = "uk_vehicle_photos_vehicle_id", columnNames = "vehicle_id")
        })
public class VehiclePhoto extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** URL·API 용 공개 id(규칙 9-1). 차량의 photoId 와 같은 값 */
    @Column(name = "public_id", nullable = false, updatable = false, length = PublicId.LENGTH,
            columnDefinition = PublicId.COLUMN_DEFINITION)
    private String publicId;

    // @OneToOne 은 이름 없는 유니크 제약을 하나 더 만듦
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    @JoinColumn(name = "vehicle_id", nullable = false, updatable = false,
            foreignKey = @ForeignKey(name = "fk_vehicle_photos_vehicle"))
    private Vehicle vehicle;

    @Column(nullable = false, updatable = false, columnDefinition = "mediumblob")
    private byte[] content;

    protected VehiclePhoto() {
    }

    public VehiclePhoto(Vehicle vehicle, byte[] content) {
        this.publicId = PublicId.generate();
        this.vehicle = vehicle;
        this.content = content;
    }

    public Long getId() {
        return id;
    }

    public String getPublicId() {
        return publicId;
    }
}
