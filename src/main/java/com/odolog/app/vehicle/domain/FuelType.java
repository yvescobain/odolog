package com.odolog.app.vehicle.domain;

import jakarta.persistence.AttributeConverter;

/**
 * 유종. 차량에는 새 기록의 기본값, 주유 기록에는 그때 넣은 것
 * 연비 구간은 유종으로 나누지 않음. 일반과 고급을 번갈아 넣어도 같은 탱크
 */
public enum FuelType {

    GASOLINE,
    PREMIUM_GASOLINE,
    DIESEL,
    LPG;

    /** 이름 그대로 문자열 저장. CHECK 없는 varchar 를 얻기 위한 변환기 */
    public static class Converter implements AttributeConverter<FuelType, String> {

        @Override
        public String convertToDatabaseColumn(FuelType value) {
            return value == null ? null : value.name();
        }

        @Override
        public FuelType convertToEntityAttribute(String value) {
            return value == null ? null : FuelType.valueOf(value);
        }
    }
}
