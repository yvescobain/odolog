package com.odolog.app.common.mail;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;

public interface MailSendCountRepository extends JpaRepository<MailSendCount, Long> {

    @Query("select coalesce(sum(c.sent), 0) from MailSendCount c where c.hourStart > :after")
    long sumSentAfter(LocalDateTime after);

    /** 그 시간의 칸이 있으면 더하고 없으면 만듦. 읽고 쓰기로 나누면 동시에 보낸 것이 하나로 세어짐 */
    @Modifying
    @Query(value = """
            insert into mail_send_counts (created_at, updated_at, hour_start, sent)
            values (:now, :now, :hourStart, 1)
            on duplicate key update sent = sent + 1, updated_at = :now
            """, nativeQuery = true)
    void addOne(LocalDateTime hourStart, LocalDateTime now);

    @Modifying
    @Query("delete from MailSendCount c where c.hourStart < :before")
    void deleteBefore(LocalDateTime before);
}
