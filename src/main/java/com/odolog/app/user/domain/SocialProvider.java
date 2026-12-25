package com.odolog.app.user.domain;

import jakarta.persistence.AttributeConverter;

/** 외부 로그인을 해 주는 곳 */
public enum SocialProvider {

    KAKAO;

    /** 이름 그대로 문자열 저장. CHECK 제약 없는 varchar 를 얻기 위한 변환기 */
    public static class Converter implements AttributeConverter<SocialProvider, String> {

        @Override
        public String convertToDatabaseColumn(SocialProvider value) {
            return value == null ? null : value.name();
        }

        @Override
        public SocialProvider convertToEntityAttribute(String value) {
            return value == null ? null : SocialProvider.valueOf(value);
        }
    }
}
