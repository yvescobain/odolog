package com.odolog.app.vehicle.domain;

import jakarta.persistence.AttributeConverter;

/**
 * 차체 색의 이름 열 가지. 화면이 이름마다 견본 색을 정함
 * 목록에 없는 색은 Vehicle 의 customColor
 */
public enum VehicleColor {

    WHITE,
    SILVER,
    GRAY,
    BLACK,
    RED,
    BLUE,
    GREEN,
    YELLOW,
    ORANGE,
    BROWN;

    /** 이름 그대로 문자열 저장. CHECK 없는 varchar 를 얻기 위한 변환기 */
    public static class Converter implements AttributeConverter<VehicleColor, String> {

        @Override
        public String convertToDatabaseColumn(VehicleColor value) {
            return value == null ? null : value.name();
        }

        @Override
        public VehicleColor convertToEntityAttribute(String value) {
            return value == null ? null : VehicleColor.valueOf(value);
        }
    }
}
