package com.odolog.app.user.domain;

import jakarta.persistence.AttributeConverter;

/** 캐릭터 색. AUTO 는 화면 모드를 따르는 무채색. 색 값은 화면 */
public enum CompanionColor {

    AUTO, WHITE, SILVER, GRAY, BLACK, RED, BLUE, GREEN, YELLOW, ORANGE, BROWN;

    /** 이름 그대로 문자열 저장. CHECK 제약 없는 varchar 를 얻기 위한 변환기 */
    public static class Converter implements AttributeConverter<CompanionColor, String> {

        @Override
        public String convertToDatabaseColumn(CompanionColor value) {
            return value == null ? null : value.name();
        }

        @Override
        public CompanionColor convertToEntityAttribute(String value) {
            return value == null ? null : CompanionColor.valueOf(value);
        }
    }
}
