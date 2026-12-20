package com.odolog.app.common.exception;

import com.odolog.app.common.exception.type.ForbiddenAccessException;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.dto.response.ErrorResponse;
import jakarta.persistence.PersistenceException;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotWritableException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;

@ExtendWith(OutputCaptureExtension.class)
class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    private static ConstraintViolationException unique(String constraintName) {
        return new ConstraintViolationException("Duplicate entry", new SQLException("Duplicate entry"),
                ConstraintViolationException.ConstraintKind.UNIQUE, constraintName);
    }

    @Test
    @DisplayName("경합으로 중복 검사를 지나친 가입은 DUPLICATE_VALUE 가 아니라 EMAIL_DUPLICATE")
    void emailRaceKeepsItsCode() {
        ResponseEntity<ErrorResponse> response = handler.handleDataIntegrityViolation(
                new DataIntegrityViolationException("x", unique("uk_users_email")));

        assertThat(response.getStatusCode().value()).isEqualTo(409);
        assertThat(response.getBody().code()).isEqualTo(ErrorCode.EMAIL_DUPLICATE);
    }

    @Test
    @DisplayName("커밋 시점 위반처럼 한 겹 더 감싸여 와도 번호판 제약을 알아본다")
    void plateRaceThroughWrappedCause() {
        // 번호판 수정은 커밋 때 flush 되어 원인이 한 겹 더 감싸임
        ResponseEntity<ErrorResponse> response = handler.handleDataIntegrityViolation(
                new DataIntegrityViolationException("x",
                        new PersistenceException("commit", unique("uk_vehicles_user_plate_number"))));

        assertThat(response.getStatusCode().value()).isEqualTo(409);
        assertThat(response.getBody().code()).isEqualTo(ErrorCode.PLATE_DUPLICATE);
    }

    @Test
    @DisplayName("데드락으로 진 쪽은 500 이 아니라 409 CONCURRENT_UPDATE — 같은 차량에 주유 두 건을 동시에 저장할 때")
    void deadlockIsConcurrentUpdate() {
        // 둘 다 자식 행 INSERT 로 차량 행 공유 잠금 → 차량 주행거리 UPDATE 에서 서로 대기
        ResponseEntity<ErrorResponse> response = handler.handleConcurrencyFailure(
                new CannotAcquireLockException("Deadlock found when trying to get lock"));

        assertThat(response.getStatusCode().value()).isEqualTo(409);
        assertThat(response.getBody().code()).isEqualTo(ErrorCode.CONCURRENT_UPDATE);
    }

    @Test
    @DisplayName("이름을 모르는 유니크 제약은 그대로 DUPLICATE_VALUE")
    void unknownUniqueConstraint() {
        ResponseEntity<ErrorResponse> response = handler.handleDataIntegrityViolation(
                new DataIntegrityViolationException("x", unique("uk_something_else")));

        assertThat(response.getBody().code()).isEqualTo(ErrorCode.DUPLICATE_VALUE);
    }

    @Test
    @DisplayName("부모 처리기가 500 으로 처리한 예외도 로그에 남긴다 — 응답 직렬화 실패")
    void parentHandled500IsLogged(CapturedOutput output) throws Exception {
        ResponseEntity<Object> response = handler.handleException(
                new HttpMessageNotWritableException("응답을 JSON 으로 못 씀"),
                new ServletWebRequest(new MockHttpServletRequest(), new MockHttpServletResponse()));

        assertThat(response.getStatusCode().value()).isEqualTo(500);
        assertThat(((ErrorResponse) response.getBody()).code()).isEqualTo(ErrorCode.SERVER_ERROR);
        assertThat(output).contains("응답을 JSON 으로 못 씀");
    }

    @Test
    @DisplayName("스프링이 413 으로 처리한 예외는 BAD_REQUEST 가 아니라 PAYLOAD_TOO_LARGE")
    void payloadTooLargeKeepsItsCode() throws Exception {
        ResponseEntity<Object> response = handler.handleException(
                new MaxUploadSizeExceededException(10),
                new ServletWebRequest(new MockHttpServletRequest(), new MockHttpServletResponse()));

        assertThat(response.getStatusCode().value()).isEqualTo(413);
        assertThat(((ErrorResponse) response.getBody()).code()).isEqualTo(ErrorCode.PAYLOAD_TOO_LARGE);
    }

    @Test
    @DisplayName("이미 보내기 시작한 응답에는 오류 본문을 쓰지 않는다")
    void committedResponseIsLeftAlone() throws Exception {
        MockHttpServletResponse committed = new MockHttpServletResponse();
        committed.setCommitted(true);

        ResponseEntity<Object> response = handler.handleException(
                new HttpMessageNotWritableException("응답 도중 실패"),
                new ServletWebRequest(new MockHttpServletRequest(), committed));

        assertThat(response).isNull();
    }

    @Test
    @DisplayName("공유받은 사람의 주인 전용 요청은 403 과 우리 코드")
    void forbiddenIs403() {
        ResponseEntity<ErrorResponse> response = handler.handleForbiddenAccess(
                new ForbiddenAccessException(ErrorCode.FORBIDDEN, "주인만"));

        assertThat(response.getStatusCode().value()).isEqualTo(403);
        assertThat(response.getBody().code()).isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    @DisplayName("서비스가 던진 409 는 그 코드 그대로")
    void conflictKeepsCode() {
        ResponseEntity<ErrorResponse> response = handler.handleConflict(
                new ConflictException(ErrorCode.ODOMETER_DECREASE, "줄어듦"));

        assertThat(response.getStatusCode().value()).isEqualTo(409);
        assertThat(response.getBody().code()).isEqualTo(ErrorCode.ODOMETER_DECREASE);
    }

    @Test
    @DisplayName("유니크가 아닌 제약 위반(외래키·NOT NULL)은 409 가 아니라 500 SAVE_FAILED 이고 로그에 남는다 — 스키마 어긋남을 숨기지 않게")
    void nonUniqueViolationIs500(CapturedOutput output) {
        ConstraintViolationException foreignKey = new ConstraintViolationException("fk", new SQLException("fk"),
                ConstraintViolationException.ConstraintKind.FOREIGN_KEY, "fk_vehicles_user");

        ResponseEntity<ErrorResponse> response = handler.handleDataIntegrityViolation(
                new DataIntegrityViolationException("x", foreignKey));

        assertThat(response.getStatusCode().value()).isEqualTo(500);
        assertThat(response.getBody().code()).isEqualTo(ErrorCode.SAVE_FAILED);
        assertThat(response.getBody().message()).doesNotContain("fk_vehicles_user");
        assertThat(output).contains("데이터 제약 위반");
    }

    @Test
    @DisplayName("원인 사슬에 제약 정보가 아예 없어도 500 SAVE_FAILED")
    void violationWithoutConstraintIs500() {
        ResponseEntity<ErrorResponse> response = handler.handleDataIntegrityViolation(
                new DataIntegrityViolationException("x", new SQLException("Data too long")));

        assertThat(response.getStatusCode().value()).isEqualTo(500);
        assertThat(response.getBody().code()).isEqualTo(ErrorCode.SAVE_FAILED);
    }

    @Test
    @DisplayName("이름 붙은 정비 종류 제약은 SERVICE_TYPE_DUPLICATE")
    void customTypeRaceKeepsItsCode() {
        ResponseEntity<ErrorResponse> response = handler.handleDataIntegrityViolation(
                new DataIntegrityViolationException("x", unique("uk_custom_service_types_user_name")));

        assertThat(response.getBody().code()).isEqualTo(ErrorCode.SERVICE_TYPE_DUPLICATE);
    }
}
