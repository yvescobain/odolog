package com.odolog.app.reminder;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.renewal.domain.RenewalKind;
import com.odolog.app.summary.HomeSummaryService;
import com.odolog.app.summary.dto.response.HomeSummaryResponse;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.UpcomingRenewal;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.UpcomingService;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 언제 보내는지(사용자 시간대의 월요일 9시 이후 한 번), 무엇을 싣는지(지남·곧만) */
@ExtendWith(MockitoExtension.class)
class ReminderServiceTest {

    // 2026-12-21 은 월요일. 서울 09:30 = UTC 00:30
    private static final Instant MONDAY_0930_SEOUL = Instant.parse("2026-12-21T00:30:00Z");
    private static final LocalDate MONDAY = LocalDate.of(2026, 12, 21);

    @Mock
    private UserRepository userRepository;

    @Mock
    private HomeSummaryService homeSummaryService;

    @Mock
    private ReminderMailer mailer;

    @InjectMocks
    private ReminderService reminderService;

    private User user;

    @BeforeEach
    void setUp() {
        user = new User("me@odolog.com", "hash", "나");
        ReflectionTestUtils.setField(user, "id", 1L);
        user.turnOnReminderEmail("token");
        // 수신 거부 시험은 보내기 경로를 안 타므로 lenient
        lenient().when(userRepository.findReminderRecipientIds()).thenReturn(List.of(1L));
        lenient().when(userRepository.findById(1L)).thenReturn(Optional.of(user));
    }

    @Test
    @DisplayName("월요일 9시 이후면 그날을 차지하고 지남·곧인 정비와 일정만 보낸다")
    void sendsOnlyDueItems() {
        when(userRepository.claimReminder(1L, MONDAY)).thenReturn(1);
        when(homeSummaryService.summarize(1L, MONDAY, "KRW")).thenReturn(summary(
                List.of(service(ServiceType.ENGINE_OIL, true, false), service(ServiceType.TIRE, false, true),
                        service(ServiceType.BATTERY, false, false)),
                List.of(renewal(true), renewal(false))));

        assertThat(reminderService.sendDue(MONDAY_0930_SEOUL)).isEqualTo(1);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<UpcomingService>> services = ArgumentCaptor.forClass(List.class);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<UpcomingRenewal>> renewals = ArgumentCaptor.forClass(List.class);
        verify(mailer).send(any(), services.capture(), renewals.capture());
        assertThat(services.getValue()).extracting(UpcomingService::type)
                .containsExactly(ServiceType.ENGINE_OIL, ServiceType.TIRE);
        assertThat(renewals.getValue()).hasSize(1);
    }

    @Test
    @DisplayName("사용자 시간대로 본다 — 서울이 월요일 9시 반이어도 뉴욕은 일요일이라 보내지 않는다")
    void usesUserTimeZone() {
        user.changeTimeZone("America/New_York");

        assertThat(reminderService.sendDue(MONDAY_0930_SEOUL)).isZero();
        verify(userRepository, never()).claimReminder(any(), any());
    }

    @Test
    @DisplayName("월요일이어도 9시 전이면 기다린다")
    void waitsUntilNine() {
        assertThat(reminderService.sendDue(Instant.parse("2026-12-20T23:30:00Z"))).isZero();
        verify(userRepository, never()).claimReminder(any(), any());
    }

    @Test
    @DisplayName("이미 차지한 날(앞선 실행·다른 서버)이면 보내지 않는다")
    void skipsWhenAlreadyClaimed() {
        when(userRepository.claimReminder(1L, MONDAY)).thenReturn(0);

        assertThat(reminderService.sendDue(MONDAY_0930_SEOUL)).isZero();
        verify(homeSummaryService, never()).summarize(any(), any(), any());
    }

    @Test
    @DisplayName("챙길 것이 없으면 메일을 보내지 않는다")
    void staysQuietWhenNothingDue() {
        when(userRepository.claimReminder(1L, MONDAY)).thenReturn(1);
        when(homeSummaryService.summarize(1L, MONDAY, "KRW"))
                .thenReturn(summary(List.of(service(ServiceType.BATTERY, false, false)), List.of(renewal(false))));

        assertThat(reminderService.sendDue(MONDAY_0930_SEOUL)).isZero();
        verify(mailer, never()).send(any(), anyList(), anyList());
    }

    private static UpcomingService service(ServiceType type, boolean overdue, boolean dueSoon) {
        return new UpcomingService("V1", "현대 아반떼", type, overdue, dueSoon, null, overdue ? -3 : 10,
                null, LocalDate.of(2026, 12, 18), null, null, null);
    }

    private static UpcomingRenewal renewal(boolean dueSoon) {
        return new UpcomingRenewal("V1", "현대 아반떼", "R1", RenewalKind.INSURANCE, null,
                LocalDate.of(2027, 1, 5), 12, false, dueSoon, dueSoon ? 15 : 200);
    }

    private static HomeSummaryResponse summary(List<UpcomingService> upcoming, List<UpcomingRenewal> renewals) {
        return new HomeSummaryResponse(1, 0, 0, "KRW", 0, 0, 0, 0, 0, List.of(), List.of(), List.of(), List.of(),
                List.of(), upcoming, upcoming.size(), renewals, renewals.size());
    }

    @Test
    @DisplayName("한 사람의 실패가 다음 사람을 막지 않는다 — 실패는 로그로, 센 수에는 보낸 사람만")
    void oneFailureDoesNotStopOthers() {
        User other = new User("you@odolog.com", "hash", "너");
        ReflectionTestUtils.setField(other, "id", 2L);
        other.turnOnReminderEmail("token2");
        when(userRepository.findReminderRecipientIds()).thenReturn(List.of(1L, 2L));
        when(userRepository.findById(2L)).thenReturn(Optional.of(other));
        when(userRepository.claimReminder(any(), eq(MONDAY))).thenReturn(1);
        when(homeSummaryService.summarize(1L, MONDAY, "KRW")).thenThrow(new IllegalStateException("집계 실패"));
        when(homeSummaryService.summarize(2L, MONDAY, "KRW"))
                .thenReturn(summary(List.of(service(ServiceType.ENGINE_OIL, true, false)), List.of()));

        assertThat(reminderService.sendDue(MONDAY_0930_SEOUL)).isEqualTo(1);
        verify(mailer).send(eq(other), anyList(), anyList());
    }

    @Test
    @DisplayName("메일 발송이 실패해도 다음 사람으로 넘어간다")
    void mailFailureIsIsolated() {
        when(userRepository.claimReminder(1L, MONDAY)).thenReturn(1);
        when(homeSummaryService.summarize(1L, MONDAY, "KRW"))
                .thenReturn(summary(List.of(), List.of(renewal(true))));
        doThrow(new IllegalStateException("SMTP")).when(mailer).send(any(), anyList(), anyList());

        assertThat(reminderService.sendDue(MONDAY_0930_SEOUL)).isZero();
    }

    @Test
    @DisplayName("목록을 뽑은 뒤 그 사이 알림을 끈 사람과 탈퇴한 사람은 차지하지 않는다")
    void skipsTurnedOffOrGone() {
        user.turnOffReminderEmail();
        assertThat(reminderService.sendDue(MONDAY_0930_SEOUL)).isZero();

        when(userRepository.findById(1L)).thenReturn(Optional.empty());
        assertThat(reminderService.sendDue(MONDAY_0930_SEOUL)).isZero();

        verify(userRepository, never()).claimReminder(any(), any());
    }

    @Test
    @DisplayName("월요일이 아니면 9시가 넘어도 보내지 않는다")
    void onlyOnMonday() {
        assertThat(reminderService.sendDue(Instant.parse("2026-12-22T00:30:00Z"))).isZero();
        verify(userRepository, never()).claimReminder(any(), any());
    }

    @Test
    @DisplayName("수신 거부 링크는 그 토큰의 사용자만 끈다")
    void unsubscribeTurnsOff() {
        when(userRepository.findByReminderToken("token")).thenReturn(Optional.of(user));

        reminderService.unsubscribe("token");

        assertThat(user.isReminderEmail()).isFalse();
    }

    @Test
    @DisplayName("없는 토큰도 오류 없이 지나간다 — 링크가 무엇을 가리키는지 말하지 않게")
    void unsubscribeUnknownTokenIsSilent() {
        when(userRepository.findByReminderToken("nope")).thenReturn(Optional.empty());

        reminderService.unsubscribe("nope");

        assertThat(user.isReminderEmail()).isTrue();
    }

    @Test
    @DisplayName("일정은 지남만·곧만인 것을 모두 보내고 여유 있는 것은 뺀다. 정비 없이 일정만이어도 보낸다")
    void sendsRenewalsOnly() {
        UpcomingRenewal overdue = new UpcomingRenewal("V1", "현대 아반떼", "R1", RenewalKind.INSPECTION, null,
                LocalDate.of(2026, 12, 1), null, true, false, -5);
        UpcomingRenewal soon = renewal(true);
        UpcomingRenewal later = renewal(false);
        when(userRepository.claimReminder(1L, MONDAY)).thenReturn(1);
        when(homeSummaryService.summarize(1L, MONDAY, "KRW")).thenReturn(summary(
                List.of(service(ServiceType.BATTERY, false, false)), List.of(overdue, soon, later)));

        assertThat(reminderService.sendDue(MONDAY_0930_SEOUL)).isEqualTo(1);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<UpcomingService>> services = ArgumentCaptor.forClass(List.class);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<UpcomingRenewal>> renewals = ArgumentCaptor.forClass(List.class);
        verify(mailer).send(any(), services.capture(), renewals.capture());
        assertThat(services.getValue()).isEmpty();
        assertThat(renewals.getValue()).containsExactly(overdue, soon);
    }
}
