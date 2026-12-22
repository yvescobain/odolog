package com.odolog.app.common.mail;

import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.transaction.PlatformTransactionManager;

import static org.mockito.Mockito.mock;

/** 메일러 단위 테스트용. 한도에 닿지 않는 문. 한도 자체는 MailOutboxTest */
public final class MailOutboxes {

    private MailOutboxes() {
    }

    public static MailOutbox unlimited(JavaMailSender mailSender) {
        return new MailOutbox(mailSender, mock(MailSendCountRepository.class), mock(PlatformTransactionManager.class),
                Integer.MAX_VALUE, 0);
    }
}
