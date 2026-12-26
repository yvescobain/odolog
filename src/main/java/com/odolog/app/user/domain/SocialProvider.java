package com.odolog.app.user.domain;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import jakarta.persistence.AttributeConverter;

/** 외부 로그인을 해 주는 곳 */
public enum SocialProvider {

    KAKAO("kakao", "카카오"),
    GOOGLE("google", "구글");

    private final String path;
    private final String displayName;

    SocialProvider(String path, String displayName) {
        this.path = path;
        this.displayName = displayName;
    }

    /** 주소·쿠키 이름에 들어가는 이름. 콘솔에 등록한 돌아올 주소와 짝이라 바꾸지 않음 */
    public String path() {
        return path;
    }

    /** 로그·개발자용 문구에 */
    public String displayName() {
        return displayName;
    }

    /** 모르는 이름이면 없는 주소와 같은 404 */
    public static SocialProvider fromPath(String path) {
        for (SocialProvider provider : values()) {
            if (provider.path.equals(path)) {
                return provider;
            }
        }
        throw new ResourceNotFoundException(ErrorCode.NOT_FOUND, "없는 로그인 방법입니다.");
    }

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
