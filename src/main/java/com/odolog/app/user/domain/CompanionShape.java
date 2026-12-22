package com.odolog.app.user.domain;

import jakarta.persistence.AttributeConverter;

/** 캐릭터 모양. NONE 은 숨김. 그리는 일은 화면 */
public enum CompanionShape {

    NONE, DROP, CIRCLE, PEBBLE, CLOUD, GHOST, CAT, DROID, STAR;

    /** 이름 그대로 문자열 저장. CHECK 제약 없는 varchar 를 얻기 위한 변환기 */
    public static class Converter implements AttributeConverter<CompanionShape, String> {

        @Override
        public String convertToDatabaseColumn(CompanionShape value) {
            return value == null ? null : value.name();
        }

        @Override
        public CompanionShape convertToEntityAttribute(String value) {
            return value == null ? null : CompanionShape.valueOf(value);
        }
    }
}
