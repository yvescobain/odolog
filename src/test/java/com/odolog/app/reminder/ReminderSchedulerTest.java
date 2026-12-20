package com.odolog.app.reminder;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

/** 예약 작업이 뜨는 조건과 하는 일 */
class ReminderSchedulerTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withBean(ReminderService.class, () -> mock(ReminderService.class))
            .withUserConfiguration(ReminderScheduler.class);

    @Test
    @DisplayName("메일 로그인 이름이 없으면 예약 작업째 뜨지 않는다 — 보낼 수 없는 메일을 매시 만들지 않게")
    void absentWithoutMailUsername() {
        runner.run(context -> assertThat(context).doesNotHaveBean(ReminderScheduler.class));
        runner.withPropertyValues("spring.mail.username=")
                .run(context -> assertThat(context).doesNotHaveBean(ReminderScheduler.class));
    }

    @Test
    @DisplayName("메일 로그인 이름이 있으면 뜨고, 끄는 설정이 있으면 뜨지 않는다")
    void presentWithMailUsernameUnlessDisabled() {
        runner.withPropertyValues("spring.mail.username=me@example.com")
                .run(context -> assertThat(context).hasSingleBean(ReminderScheduler.class));
        runner.withPropertyValues("spring.mail.username=me@example.com", "odolog.reminder.enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(ReminderScheduler.class));
    }

    @Test
    @DisplayName("한 번 돌면 지금 시각으로 보낼 사람을 고르게 맡긴다")
    void runPassesNow() {
        ReminderService service = mock(ReminderService.class);
        Instant before = Instant.now();

        new ReminderScheduler(service).run();

        verify(service).sendDue(argThat(now ->
                !now.isBefore(before) && Duration.between(before, now).compareTo(Duration.ofSeconds(5)) < 0));
    }
}
