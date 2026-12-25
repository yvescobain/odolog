package com.odolog.app.vehicle.domain;

import jakarta.persistence.AttributeConverter;

/**
 * 차 종류. 화면이 이 값으로 차 그림의 모양을 고름
 * 사용자가 직접 고른 값만 저장. 모델명으로 짐작한 값은 화면이 볼 때마다 계산(규칙 18)
 */
public enum BodyType {

    COMPACT,
    HATCHBACK,
    SEDAN,
    COUPE,
    SUV,
    VAN,
    PICKUP,
    TRUCK;

    /** 이름 그대로 문자열 저장. CHECK 없는 varchar 를 얻기 위한 변환기 */
    public static class Converter implements AttributeConverter<BodyType, String> {

        @Override
        public String convertToDatabaseColumn(BodyType value) {
            return value == null ? null : value.name();
        }

        @Override
        public BodyType convertToEntityAttribute(String value) {
            return value == null ? null : BodyType.valueOf(value);
        }
    }
}
