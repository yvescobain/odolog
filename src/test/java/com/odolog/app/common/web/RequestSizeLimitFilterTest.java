package com.odolog.app.common.web;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.servlet.filter.OrderedFormContentFilter;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RequestSizeLimitFilterTest {

    private final RequestSizeLimitFilter filter = new RequestSizeLimitFilter(10);

    @Test
    @DisplayName("본문을 먼저 읽는 FormContentFilter 보다 앞, CORS 보다 뒤")
    void runsBeforeFormContentFilter() {
        int order = RequestSizeLimitFilter.class.getAnnotation(Order.class).value();

        assertThat(order).isLessThan(OrderedFormContentFilter.DEFAULT_ORDER);
        assertThat(order).isGreaterThan(Ordered.HIGHEST_PRECEDENCE);
    }

    @Test
    @DisplayName("길이를 밝힌 본문이 상한을 넘으면 읽기 전에 413")
    void rejectsDeclaredOversizedBody() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/users/login");
        request.setContent(new byte[11]);
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        assertThat(response.getStatus()).isEqualTo(413);
        assertThat(response.getContentAsString()).contains("PAYLOAD_TOO_LARGE");
        assertThat(chain.getRequest()).isNull();
    }

    @Test
    @DisplayName("길이를 밝히지 않은 본문도 상한까지만 읽는다")
    void cutsUndeclaredOversizedBody() throws Exception {
        // chunked 처럼 길이 없는 요청
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/users/login") {
            @Override
            public long getContentLengthLong() {
                return -1;
            }
        };
        request.setContent(new byte[11]);
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, new MockHttpServletResponse(), chain);

        InputStream body = chain.getRequest().getInputStream();
        assertThatThrownBy(body::readAllBytes).isInstanceOf(IOException.class);
    }

    @Test
    @DisplayName("상한 안의 본문은 그대로 읽힌다")
    void passesSmallBody() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/users/login");
        request.setContent(new byte[10]);
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, new MockHttpServletResponse(), chain);

        assertThat(chain.getRequest().getInputStream().readAllBytes()).hasSize(10);
    }

    @Test
    @DisplayName("문자로 읽어도 상한에서 끊긴다")
    void limitsReader() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("PATCH", "/api/users/me") {
            @Override
            public long getContentLengthLong() {
                return -1;
            }
        };
        request.setContent(new byte[11]);
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, new MockHttpServletResponse(), chain);

        BufferedReader reader = chain.getRequest().getReader();
        assertThatThrownBy(() -> reader.lines().count()).hasRootCauseInstanceOf(IOException.class);
    }

    private static MockHttpServletRequest undeclared(String method, byte[] content) {
        MockHttpServletRequest request = new MockHttpServletRequest(method, "/api/users/me") {
            @Override
            public long getContentLengthLong() {
                return -1;
            }
        };
        request.setContent(content);
        return request;
    }

    @Test
    @DisplayName("한 바이트씩 읽어도 상한에서 끊기고, 상한 딱까지는 읽은 뒤 끝(-1)을 돌려준다")
    void singleByteReads() throws Exception {
        MockFilterChain over = new MockFilterChain();
        filter.doFilter(undeclared("POST", new byte[11]), new MockHttpServletResponse(), over);
        InputStream overBody = over.getRequest().getInputStream();
        for (int i = 0; i < 10; i++) {
            assertThat(overBody.read()).isNotEqualTo(-1);
        }
        assertThatThrownBy(overBody::read).isInstanceOf(IOException.class);

        MockFilterChain exact = new MockFilterChain();
        filter.doFilter(undeclared("POST", new byte[10]), new MockHttpServletResponse(), exact);
        InputStream exactBody = exact.getRequest().getInputStream();
        for (int i = 0; i < 10; i++) {
            exactBody.read();
        }
        assertThat(exactBody.read()).isEqualTo(-1);
        assertThat(exactBody.read(new byte[4], 0, 4)).isEqualTo(-1);
    }

    @Test
    @DisplayName("같은 요청에서 스트림을 두 번 받아도 같은 집계 — 나눠 읽어 상한을 피하지 못한다")
    void sameStreamTwice() throws Exception {
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(undeclared("POST", new byte[11]), new MockHttpServletResponse(), chain);

        chain.getRequest().getInputStream().readNBytes(6);
        assertThat(chain.getRequest().getInputStream()).isSameAs(chain.getRequest().getInputStream());
        assertThatThrownBy(() -> chain.getRequest().getInputStream().readAllBytes()).isInstanceOf(IOException.class);
    }

    @Test
    @DisplayName("문자 인코딩을 밝히면 그 인코딩으로 읽는다(한글 UTF-8), 없으면 ISO-8859-1")
    void readerCharset() throws Exception {
        RequestSizeLimitFilter roomy = new RequestSizeLimitFilter(100);
        MockHttpServletRequest utf8 = undeclared("POST", "닉네임".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        utf8.setCharacterEncoding("UTF-8");
        MockFilterChain chain = new MockFilterChain();
        roomy.doFilter(utf8, new MockHttpServletResponse(), chain);
        assertThat(chain.getRequest().getReader().readLine()).isEqualTo("닉네임");

        MockHttpServletRequest latin = undeclared("POST", new byte[] {(byte) 0xE9});
        MockFilterChain latinChain = new MockFilterChain();
        roomy.doFilter(latin, new MockHttpServletResponse(), latinChain);
        assertThat(latinChain.getRequest().getReader().readLine()).isEqualTo("é");
    }

    @Test
    @DisplayName("감싼 스트림은 끝남·준비됨·비동기 읽기 등록을 원본에 넘긴다")
    void delegatesStreamState() throws Exception {
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(undeclared("POST", new byte[3]), new MockHttpServletResponse(), chain);
        jakarta.servlet.ServletInputStream body = chain.getRequest().getInputStream();

        assertThat(body.isFinished()).isFalse();
        assertThat(body.isReady()).isTrue();
        body.readAllBytes();
        assertThat(body.isFinished()).isTrue();
        // 목 스트림은 비동기 읽기를 지원하지 않아 원본의 예외가 그대로 올라옴 — 원본에 넘겼다는 증거
        assertThatThrownBy(() -> body.setReadListener(null)).isInstanceOf(UnsupportedOperationException.class);
    }
}
