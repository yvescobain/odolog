package com.odolog.app.user;

import com.odolog.app.user.domain.SocialProvider;

/**
 * 외부 로그인이 확인해 준 사람. 우리가 쓰는 것만
 * id 는 그쪽 회원번호라 provider 와 짝일 때만 한 사람을 가리킴
 * verifiedEmail 은 그쪽이 본인 확인한 주소만, 믿을 수 있는 것이 없으면 null
 */
public record SocialProfile(SocialProvider provider, String id, String verifiedEmail) {
}
