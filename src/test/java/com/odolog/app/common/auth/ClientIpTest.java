package com.odolog.app.common.auth;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;

class ClientIpTest {

    private static MockHttpServletRequest from(String address) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr(address);
        return request;
    }

    @Test
    @DisplayName("IPv6 는 앞 64비트로 묶는다 — 한 가입자의 주소 범위 안에서 바꿔 가며 우회하지 못하게")
    void groupsIpv6ByPrefix() {
        assertThat(ClientIp.of(from("2001:db8:1:2:aaaa::1"))).isEqualTo(ClientIp.of(from("2001:db8:1:2:bbbb::9")));
        assertThat(ClientIp.of(from("2001:db8:1:3::1"))).isNotEqualTo(ClientIp.of(from("2001:db8:1:2::1")));
    }

    @Test
    @DisplayName("IPv4 는 그대로")
    void keepsIpv4() {
        assertThat(ClientIp.of(from("192.0.2.1"))).isEqualTo("192.0.2.1");
    }

    @Test
    @DisplayName("IPv4 를 담은 IPv6 표기는 IPv4 로 읽혀 묶지 않고 그대로")
    void ipv4MappedIsLeftAsIs() {
        assertThat(ClientIp.of(from("::ffff:192.0.2.1"))).isEqualTo("::ffff:192.0.2.1");
    }

    @Test
    @DisplayName("주소가 없으면 null, 깨진 IPv6 표기는 그대로 — 예외로 요청을 막지 않는다")
    void missingOrBrokenAddress() {
        assertThat(ClientIp.of(from(null))).isNull();
        assertThat(ClientIp.of(from("zz::not:an:ip"))).isEqualTo("zz::not:an:ip");
    }

    @Test
    @DisplayName("같은 /64 는 표기 방식(생략·대소문자)이 달라도 같은 키")
    void sameNetworkDifferentNotation() {
        assertThat(ClientIp.of(from("2001:DB8:0:0:1::1"))).isEqualTo(ClientIp.of(from("2001:db8::1:0:0:2")));
        assertThat(ClientIp.of(from("2001:db8::1"))).endsWith("/64");
    }
}
