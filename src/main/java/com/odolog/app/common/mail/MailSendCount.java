package com.odolog.app.common.mail;

import com.odolog.app.common.domain.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDateTime;

/** 한 시간 동안 보낸 메일 수. 더하기는 리포지토리의 한 문장으로만 */
@Entity
@Table(name = "mail_send_counts",
        uniqueConstraints = @UniqueConstraint(name = "uk_mail_send_counts_hour_start", columnNames = "hour_start"))
public class MailSendCount extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "hour_start", nullable = false)
    private LocalDateTime hourStart;

    @Column(nullable = false)
    private int sent;

    protected MailSendCount() {
    }
}
