package com.odolog.app.reminder;

import com.odolog.app.common.mail.MailOutboxes;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.renewal.domain.RenewalKind;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.UpcomingRenewal;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.UpcomingService;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.UnitSystem;
import com.odolog.app.user.domain.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;

/** 알림 메일의 받는 사람·언어·단위·수신 거부 링크 */
class ReminderMailerTest {

    private final JavaMailSender mailSender = mock(JavaMailSender.class);
    private final ReminderMailer mailer = new ReminderMailer(MailOutboxes.unlimited(mailSender), "http://localhost:5173", "");

    @Test
    @DisplayName("한국어: 정비는 남은 날·거리, 일정은 마감일과 함께, 끝에 수신 거부 링크(토큰 인코딩)")
    void composesKorean() {
        User user = user(Language.KO, UnitSystem.KM_PER_L, "a+b");

        SimpleMailMessage message = mailer.compose(user,
                List.of(new UpcomingService("V1", "현대 아반떼", ServiceType.ENGINE_OIL, true, false, -1200, -3,
                        null, null, null, null, null)),
                List.of(new UpcomingRenewal("V1", "현대 아반떼", "R1", RenewalKind.INSURANCE, null,
                        LocalDate.of(2027, 1, 5), 12, false, true, 15)));

        assertThat(message.getTo()).containsExactly("me@odolog.com");
        assertThat(message.getSubject()).isEqualTo("[오도로그] 이번 주 챙길 일 2건");
        assertThat(message.getText())
                .contains("- 현대 아반떼 · 엔진오일: 지남 (3일 지남, 1,200 km 지남)")
                .contains("- 현대 아반떼 · 보험 만기: 곧 (2027-01-05, 15일 남음)")
                .contains("http://localhost:5173/reminders/unsubscribe?token=a%2Bb");
    }

    @Test
    @DisplayName("영어·마일: 거리를 마일로 바꾸고 만든 종류는 그 이름으로")
    void composesEnglishInMiles() {
        User user = user(Language.EN, UnitSystem.MPG_US, "token");

        SimpleMailMessage message = mailer.compose(user,
                List.of(new UpcomingService("V1", "Kia Carnival", ServiceType.OTHER, false, true, 1000, null,
                        null, null, null, null, "Dashcam check")),
                List.of());

        assertThat(message.getSubject()).isEqualTo("[OdoLog] 1 to take care of this week");
        assertThat(message.getText()).contains("- Kia Carnival · Dashcam check: due soon (621 mi left)");
    }

    @Test
    @DisplayName("발송이 실패해도 예외를 밖으로 내지 않는다 — 다른 사용자의 확인을 막지 않게")
    void swallowsSendFailure() {
        doThrow(new MailSendException("down")).when(mailSender).send(any(SimpleMailMessage.class));

        assertThatCode(() -> mailer.send(user(Language.JA, UnitSystem.KM_PER_L, "t"), List.of(), List.of()))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("모든 언어가 정비 15종·일정 4종을 자기 말로 적는다 — enum 이름이 메일에 새지 않는다")
    void everyLanguageNamesEveryKind() {
        List<UpcomingService> services = new ArrayList<>();
        for (ServiceType type : ServiceType.values()) {
            services.add(new UpcomingService("V1", "Car", type, true, false, -10, null, null, null, null, null, null));
        }
        List<UpcomingRenewal> renewals = new ArrayList<>();
        for (RenewalKind kind : RenewalKind.values()) {
            renewals.add(new UpcomingRenewal("V1", "Car", "R" + kind, kind, null, LocalDate.of(2027, 1, 5), null,
                    false, true, 3));
        }

        for (Language language : Language.values()) {
            String text = mailer.compose(user(language, UnitSystem.KM_PER_L, "t"), services, renewals).getText();
            for (ServiceType type : ServiceType.values()) {
                assertThat(text).as(language + " " + type).doesNotContain(type.name());
            }
            for (RenewalKind kind : RenewalKind.values()) {
                assertThat(text).as(language + " " + kind).doesNotContain(": " + kind.name());
            }
            assertThat(text.lines().filter(line -> line.startsWith("- Car · ")).count()).as(language.name())
                    .isEqualTo(ServiceType.values().length + RenewalKind.values().length);
        }
    }

    @Test
    @DisplayName("일정만 있으면 정비 머리말이 없고, 정비만 있으면 일정 머리말이 없다")
    void headingsOnlyForPresentSections() {
        User user = user(Language.KO, UnitSystem.KM_PER_L, "t");
        UpcomingService service = new UpcomingService("V1", "차", ServiceType.TIRE, false, true, 500, null,
                null, null, null, null, null);
        UpcomingRenewal renewal = new UpcomingRenewal("V1", "차", "R1", RenewalKind.TAX, null,
                LocalDate.of(2027, 1, 5), 6, false, true, 5);

        List<String> onlyRenewals = mailer.compose(user, List.of(), List.of(renewal)).getText().lines().toList();
        assertThat(onlyRenewals).contains("일정").doesNotContain("정비");

        List<String> onlyServices = mailer.compose(user, List.of(service), List.of()).getText().lines().toList();
        assertThat(onlyServices).contains("정비").doesNotContain("일정");
    }

    @Test
    @DisplayName("정비의 기준이 하나뿐이면 그 하나만, 둘 다 없으면 괄호째 뺀다")
    void serviceDetailShowsOnlyKnownCriteria() {
        User user = user(Language.KO, UnitSystem.KM_PER_L, "t");
        String text = mailer.compose(user, List.of(
                new UpcomingService("V1", "차", ServiceType.WIPER, false, true, null, 10, null, null, null, null, null),
                new UpcomingService("V1", "차", ServiceType.TIRE, false, true, 800, null, null, null, null, null, null),
                new UpcomingService("V1", "차", ServiceType.BATTERY, true, false, null, null, null, null, null, null, null)),
                List.of()).getText();

        assertThat(text).contains("- 차 · 와이퍼: 곧 (10일 남음)\n")
                .contains("- 차 · 타이어: 곧 (800 km 남음)\n")
                .contains("- 차 · 배터리: 지남\n");
    }

    @Test
    @DisplayName("일정에 붙인 이름이 있으면 종류 대신 그 이름, 지난 일정은 지난 날 수")
    void renewalNameAndOverdue() {
        String text = mailer.compose(user(Language.KO, UnitSystem.KM_PER_L, "t"), List.of(), List.of(
                new UpcomingRenewal("V1", "차", "R1", RenewalKind.OTHER, "블랙박스 점검", LocalDate.of(2026, 12, 10), null,
                        true, false, -10))).getText();

        assertThat(text).contains("- 차 · 블랙박스 점검: 지남 (2026-12-10, 10일 지남)");
    }

    @Test
    @DisplayName("영어는 1일이면 단수, 지난 거리는 over")
    void englishSingularAndOver() {
        String text = mailer.compose(user(Language.EN, UnitSystem.KM_PER_L, "t"), List.of(
                new UpcomingService("V1", "Car", ServiceType.COOLANT, true, false, -2000, -1, null, null, null, null, null)),
                List.of()).getText();

        assertThat(text).contains("- Car · Coolant: overdue (1 day overdue, 2,000 km over)");
    }

    @Test
    @DisplayName("영국 단위도 거리는 마일, 숫자는 언어의 자리 구분")
    void ukUsesMiles() {
        String text = mailer.compose(user(Language.EN, UnitSystem.MPG_UK, "t"), List.of(
                new UpcomingService("V1", "Car", ServiceType.TIRE, false, true, 16093, null, null, null, null, null, null)),
                List.of()).getText();

        assertThat(text).contains("(10,000 mi left)");
    }

    @Test
    @DisplayName("일본어·중국어의 남은·지난 표기")
    void japaneseAndChinese() {
        List<UpcomingService> services = List.of(
                new UpcomingService("V1", "車", ServiceType.ENGINE_OIL, true, false, -100, -2, null, null, null, null, null));
        List<UpcomingRenewal> renewals = List.of(new UpcomingRenewal("V1", "車", "R1", RenewalKind.INSPECTION, null,
                LocalDate.of(2027, 1, 5), 24, false, true, 4));

        SimpleMailMessage japanese = mailer.compose(user(Language.JA, UnitSystem.KM_PER_L, "t"), services, renewals);
        assertThat(japanese.getSubject()).isEqualTo("[OdoLog] 今週気にかけること 2件");
        assertThat(japanese.getText()).contains("- 車 · エンジンオイル: 期限切れ (2日超過, 100 km 超過)")
                .contains("- 車 · 車検: まもなく (2027-01-05, 4日後)");

        SimpleMailMessage chinese = mailer.compose(user(Language.ZH, UnitSystem.KM_PER_L, "t"), services, renewals);
        assertThat(chinese.getSubject()).isEqualTo("[OdoLog] 本周需要留意的 2 项");
        assertThat(chinese.getText()).contains("- 車 · 机油: 已逾期 (逾期 2 天, 超出 100 km)")
                .contains("- 車 · 年检: 即将到期 (2027-01-05, 还剩 4 天)");
    }

    @Test
    @DisplayName("모든 언어의 메일 끝에 앱 주소와 수신 거부 링크가 있다")
    void everyLanguageEndsWithLinks() {
        for (Language language : Language.values()) {
            String text = mailer.compose(user(language, UnitSystem.KM_PER_L, "tok en"), List.of(), List.of()).getText();
            assertThat(text).as(language.name()).contains("http://localhost:5173\n")
                    .endsWith("http://localhost:5173/reminders/unsubscribe?token=tok+en\n");
        }
    }

    @Test
    @DisplayName("보내는 주소가 있으면 From 으로 싣는다")
    void setsFrom() {
        ReminderMailer withFrom = new ReminderMailer(MailOutboxes.unlimited(mailSender), "http://localhost:5173", "no-reply@odolog.app");

        assertThat(withFrom.compose(user(Language.KO, UnitSystem.KM_PER_L, "t"), List.of(), List.of()).getFrom())
                .isEqualTo("no-reply@odolog.app");
        assertThat(mailer.compose(user(Language.KO, UnitSystem.KM_PER_L, "t"), List.of(), List.of()).getFrom())
                .isNull();
    }

    @Test
    @DisplayName("보내면 만든 메일을 그대로 메일 서버에 넘긴다")
    void sendDelegates() {
        mailer.send(user(Language.KO, UnitSystem.KM_PER_L, "t"), List.of(), List.of());

        org.mockito.Mockito.verify(mailSender).send(org.mockito.ArgumentMatchers.<SimpleMailMessage>argThat(
                message -> Arrays.equals(message.getTo(), new String[] {"me@odolog.com"})));
    }

    private static User user(Language language, UnitSystem unitSystem, String token) {
        User user = new User("me@odolog.com", "hash", "나");
        user.changeLanguage(language);
        user.changeUnitSystem(unitSystem);
        user.turnOnReminderEmail(token);
        return user;
    }

    @Test
    @DisplayName("일본어·중국어의 남은 거리 표기(지나지 않은 것)")
    void japaneseAndChineseRemainingDistance() {
        List<UpcomingService> services = List.of(
                new UpcomingService("V1", "車", ServiceType.ENGINE_OIL, false, true, 800, 20, null, null, null, null, null));

        assertThat(mailer.compose(user(Language.JA, UnitSystem.KM_PER_L, "t"), services, List.of()).getText())
                .contains("(20日後, 800 km 残り)");
        assertThat(mailer.compose(user(Language.ZH, UnitSystem.KM_PER_L, "t"), services, List.of()).getText())
                .contains("还剩 800 km");
    }
}
