package com.odolog.app.common.config;

import org.hibernate.dialect.DatabaseVersion;
import org.hibernate.exception.ConstraintViolationException;
import org.hibernate.exception.LockAcquisitionException;
import org.hibernate.exception.spi.SQLExceptionConversionDelegate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;

/** MariaDB 1020(스냅숏 격리의 읽은 뒤 바뀐 행)만 잠금 실패로. 나머지는 기본 방언 그대로 */
class OdoLogMariaDBDialectTest {

    @Test
    @DisplayName("1020 은 잠금 실패(→ 409 CONCURRENT_UPDATE), 1062 중복은 기본 방언처럼 제약 위반")
    void converts1020Only() {
        for (OdoLogMariaDBDialect dialect : new OdoLogMariaDBDialect[] {
                new OdoLogMariaDBDialect(), new OdoLogMariaDBDialect(DatabaseVersion.make(12, 3))}) {
            SQLExceptionConversionDelegate delegate = dialect.buildSQLExceptionConversionDelegate();

            assertThat(delegate.convert(new SQLException("Record has changed since last read", "HY000", 1020),
                    "update", "update users set ...")).isInstanceOf(LockAcquisitionException.class);
            assertThat(delegate.convert(new SQLException("Duplicate entry 'a' for key 'uk_users_email'", "23000", 1062),
                    "insert", "insert into users ...")).isInstanceOf(ConstraintViolationException.class);
        }
    }
}
