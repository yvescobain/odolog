package com.odolog.app.reminder;

import com.odolog.app.common.mail.MailKind;
import com.odolog.app.common.mail.MailOutbox;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.renewal.domain.RenewalKind;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.UpcomingRenewal;
import com.odolog.app.summary.dto.response.HomeSummaryResponse.UpcomingService;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.UnitSystem;
import com.odolog.app.user.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.stereotype.Component;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.util.List;
import java.util.Locale;

/**
 * 주 1회 정비 알림 메일. 계정 언어·단위로. 예약 작업의 스레드에서 바로 보냄(요청 스레드가 아님)
 * 실패는 로그로만. 다음 주에 다시 확인
 */
@Component
public class ReminderMailer {

    private static final Logger log = LoggerFactory.getLogger(ReminderMailer.class);
    private static final double MILES_PER_KM = 0.621371;

    private final MailOutbox outbox;
    private final String baseUrl;
    private final String from;

    public ReminderMailer(MailOutbox outbox,
                          @Value("${odolog.app.base-url}") String baseUrl,
                          @Value("${odolog.mail.from:${spring.mail.username:}}") String from) {
        this.outbox = outbox;
        this.baseUrl = baseUrl;
        this.from = from;
    }

    public void send(User user, List<UpcomingService> services, List<UpcomingRenewal> renewals) {
        try {
            outbox.send(MailKind.REMINDER, compose(user, services, renewals));
        } catch (RuntimeException e) {
            log.error("정비 알림 메일 발송 실패. 메일 설정을 확인하세요.", e);
        }
    }

    SimpleMailMessage compose(User user, List<UpcomingService> services, List<UpcomingRenewal> renewals) {
        Words w = Words.of(user.getLanguage());
        boolean miles = user.getUnitSystem() == UnitSystem.MPG_US || user.getUnitSystem() == UnitSystem.MPG_UK;
        NumberFormat number = NumberFormat.getIntegerInstance(w.locale());

        StringBuilder text = new StringBuilder();
        text.append(w.greeting(user.getNickname())).append("\n\n");

        if (!services.isEmpty()) {
            text.append(w.servicesHeading()).append('\n');
            for (UpcomingService service : services) {
                String name = service.customTypeName() != null ? service.customTypeName() : w.serviceType(service.type());
                text.append("- ").append(service.vehicleName()).append(" · ").append(name).append(": ")
                        .append(service.overdue() ? w.overdue() : w.dueSoon());
                String detail = serviceDetail(service, w, number, miles);
                if (!detail.isEmpty()) {
                    text.append(" (").append(detail).append(')');
                }
                text.append('\n');
            }
            text.append('\n');
        }

        if (!renewals.isEmpty()) {
            text.append(w.renewalsHeading()).append('\n');
            for (UpcomingRenewal renewal : renewals) {
                String name = renewal.name() != null ? renewal.name() : w.renewalKind(renewal.kind());
                text.append("- ").append(renewal.vehicleName()).append(" · ").append(name).append(": ")
                        .append(renewal.overdue() ? w.overdue() : w.dueSoon())
                        .append(" (").append(renewal.dueDate()).append(", ")
                        .append(w.days(number.format(Math.abs(renewal.remainingDays())), renewal.remainingDays() < 0))
                        .append(")\n");
            }
            text.append('\n');
        }

        text.append(w.openApp()).append('\n').append(baseUrl).append("\n\n")
                .append(w.unsubscribe()).append('\n').append(unsubscribeLink(user.getReminderToken())).append('\n');

        SimpleMailMessage message = new SimpleMailMessage();
        // from 은 MAIL_FROM, 없으면 로그인 이름. 둘 다 비면 메일 서버가 로그인 계정으로 채움
        if (!from.isBlank()) {
            message.setFrom(from);
        }
        message.setTo(user.getEmail());
        message.setSubject(w.subject(number.format(services.size() + renewals.size())));
        message.setText(text.toString());
        return message;
    }

    /** 남은(지난) 날과 거리. 기준이 없는 쪽은 뺌 */
    private static String serviceDetail(UpcomingService service, Words w, NumberFormat number, boolean miles) {
        StringBuilder detail = new StringBuilder();
        if (service.remainingDays() != null) {
            detail.append(w.days(number.format(Math.abs(service.remainingDays())), service.remainingDays() < 0));
        }
        if (service.remainingKm() != null) {
            if (!detail.isEmpty()) {
                detail.append(", ");
            }
            int km = Math.abs(service.remainingKm());
            String distance = miles
                    ? number.format(Math.round(km * MILES_PER_KM)) + " mi"
                    : number.format(km) + " km";
            detail.append(w.distance(distance, service.remainingKm() < 0));
        }
        return detail.toString();
    }

    private String unsubscribeLink(String token) {
        return baseUrl + "/reminders/unsubscribe?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
    }

    /** 언어마다 다른 문구. switch 식이라 언어가 늘면 여기서 컴파일이 깨짐 */
    private interface Words {
        Locale locale();
        String subject(String count);
        String greeting(String nickname);
        String servicesHeading();
        String renewalsHeading();
        String overdue();
        String dueSoon();
        /** past 면 지남, 아니면 남음 */
        String days(String count, boolean past);
        String distance(String distance, boolean past);
        String serviceType(ServiceType type);
        String renewalKind(RenewalKind kind);
        String openApp();
        String unsubscribe();

        static Words of(Language language) {
            return switch (language) {
                case KO -> new Korean();
                case EN -> new English();
                case JA -> new Japanese();
                case ZH -> new Chinese();
            };
        }
    }

    private static final class Korean implements Words {
        public Locale locale() { return Locale.KOREAN; }
        public String subject(String count) { return "[오도로그] 이번 주 챙길 일 " + count + "건"; }
        public String greeting(String nickname) { return nickname + " 님, 이번 주에 챙길 정비와 일정입니다."; }
        public String servicesHeading() { return "정비"; }
        public String renewalsHeading() { return "일정"; }
        public String overdue() { return "지남"; }
        public String dueSoon() { return "곧"; }
        public String days(String count, boolean past) { return count + (past ? "일 지남" : "일 남음"); }
        public String distance(String distance, boolean past) { return distance + (past ? " 지남" : " 남음"); }
        public String serviceType(ServiceType type) {
            return switch (type) {
                case ENGINE_OIL -> "엔진오일";
                case TRANSMISSION_FLUID -> "미션오일";
                case SPARK_PLUG -> "점화 플러그";
                case TIMING_BELT -> "타이밍 벨트";
                case COOLANT -> "냉각수";
                case BRAKE_PAD -> "브레이크 패드";
                case BRAKE_FLUID -> "브레이크액";
                case TIRE -> "타이어";
                case TIRE_ROTATION -> "타이어 위치 교환";
                case WHEEL_ALIGNMENT -> "휠 얼라인먼트";
                case AIR_FILTER -> "에어 필터";
                case CABIN_FILTER -> "에어컨 필터";
                case BATTERY -> "배터리";
                case WIPER -> "와이퍼";
                case OTHER -> "기타";
            };
        }
        public String renewalKind(RenewalKind kind) {
            return switch (kind) {
                case INSPECTION -> "정기검사";
                case INSURANCE -> "보험 만기";
                case TAX -> "자동차세";
                case OTHER -> "기타";
            };
        }
        public String openApp() { return "전체 목록은 오도로그에서 볼 수 있습니다."; }
        public String unsubscribe() { return "이 메일을 그만 받으려면 아래 링크를 여세요."; }
    }

    private static final class English implements Words {
        public Locale locale() { return Locale.ENGLISH; }
        public String subject(String count) { return "[OdoLog] " + count + " to take care of this week"; }
        public String greeting(String nickname) { return "Hi " + nickname + ", here's what needs attention this week."; }
        public String servicesHeading() { return "Services"; }
        public String renewalsHeading() { return "Reminders"; }
        public String overdue() { return "overdue"; }
        public String dueSoon() { return "due soon"; }
        public String days(String count, boolean past) {
            String unit = "1".equals(count) ? " day" : " days";
            return count + unit + (past ? " overdue" : " left");
        }
        public String distance(String distance, boolean past) { return distance + (past ? " over" : " left"); }
        public String serviceType(ServiceType type) {
            return switch (type) {
                case ENGINE_OIL -> "Engine oil";
                case TRANSMISSION_FLUID -> "Transmission fluid";
                case SPARK_PLUG -> "Spark plugs";
                case TIMING_BELT -> "Timing belt";
                case COOLANT -> "Coolant";
                case BRAKE_PAD -> "Brake pads";
                case BRAKE_FLUID -> "Brake fluid";
                case TIRE -> "Tires";
                case TIRE_ROTATION -> "Tire rotation";
                case WHEEL_ALIGNMENT -> "Wheel alignment";
                case AIR_FILTER -> "Air filter";
                case CABIN_FILTER -> "Cabin filter";
                case BATTERY -> "Battery";
                case WIPER -> "Wipers";
                case OTHER -> "Other";
            };
        }
        public String renewalKind(RenewalKind kind) {
            return switch (kind) {
                case INSPECTION -> "Inspection";
                case INSURANCE -> "Insurance renewal";
                case TAX -> "Vehicle tax";
                case OTHER -> "Other";
            };
        }
        public String openApp() { return "See everything in OdoLog."; }
        public String unsubscribe() { return "To stop these emails, open this link."; }
    }

    private static final class Japanese implements Words {
        public Locale locale() { return Locale.JAPANESE; }
        public String subject(String count) { return "[OdoLog] 今週気にかけること " + count + "件"; }
        public String greeting(String nickname) { return nickname + " さん、今週気にかけたい整備と予定です。"; }
        public String servicesHeading() { return "整備"; }
        public String renewalsHeading() { return "予定"; }
        public String overdue() { return "期限切れ"; }
        public String dueSoon() { return "まもなく"; }
        public String days(String count, boolean past) { return count + (past ? "日超過" : "日後"); }
        public String distance(String distance, boolean past) { return distance + (past ? " 超過" : " 残り"); }
        public String serviceType(ServiceType type) {
            return switch (type) {
                case ENGINE_OIL -> "エンジンオイル";
                case TRANSMISSION_FLUID -> "ミッションオイル";
                case SPARK_PLUG -> "スパークプラグ";
                case TIMING_BELT -> "タイミングベルト";
                case COOLANT -> "冷却水";
                case BRAKE_PAD -> "ブレーキパッド";
                case BRAKE_FLUID -> "ブレーキフルード";
                case TIRE -> "タイヤ";
                case TIRE_ROTATION -> "タイヤローテーション";
                case WHEEL_ALIGNMENT -> "ホイールアライメント";
                case AIR_FILTER -> "エアフィルター";
                case CABIN_FILTER -> "エアコンフィルター";
                case BATTERY -> "バッテリー";
                case WIPER -> "ワイパー";
                case OTHER -> "その他";
            };
        }
        public String renewalKind(RenewalKind kind) {
            return switch (kind) {
                case INSPECTION -> "車検";
                case INSURANCE -> "保険の満期";
                case TAX -> "自動車税";
                case OTHER -> "その他";
            };
        }
        public String openApp() { return "すべての一覧は OdoLog で確認できます。"; }
        public String unsubscribe() { return "このメールの受信を止めるには、下のリンクを開いてください。"; }
    }

    private static final class Chinese implements Words {
        public Locale locale() { return Locale.SIMPLIFIED_CHINESE; }
        public String subject(String count) { return "[OdoLog] 本周需要留意的 " + count + " 项"; }
        public String greeting(String nickname) { return nickname + "，以下是本周需要留意的保养和日程。"; }
        public String servicesHeading() { return "保养"; }
        public String renewalsHeading() { return "日程"; }
        public String overdue() { return "已逾期"; }
        public String dueSoon() { return "即将到期"; }
        public String days(String count, boolean past) { return past ? "逾期 " + count + " 天" : "还剩 " + count + " 天"; }
        public String distance(String distance, boolean past) { return past ? "超出 " + distance : "还剩 " + distance; }
        public String serviceType(ServiceType type) {
            return switch (type) {
                case ENGINE_OIL -> "机油";
                case TRANSMISSION_FLUID -> "变速箱油";
                case SPARK_PLUG -> "火花塞";
                case TIMING_BELT -> "正时皮带";
                case COOLANT -> "冷却液";
                case BRAKE_PAD -> "刹车片";
                case BRAKE_FLUID -> "刹车油";
                case TIRE -> "轮胎";
                case TIRE_ROTATION -> "轮胎换位";
                case WHEEL_ALIGNMENT -> "四轮定位";
                case AIR_FILTER -> "空气滤清器";
                case CABIN_FILTER -> "空调滤清器";
                case BATTERY -> "蓄电池";
                case WIPER -> "雨刮";
                case OTHER -> "其他";
            };
        }
        public String renewalKind(RenewalKind kind) {
            return switch (kind) {
                case INSPECTION -> "年检";
                case INSURANCE -> "保险到期";
                case TAX -> "车船税";
                case OTHER -> "其他";
            };
        }
        public String openApp() { return "完整列表请在 OdoLog 中查看。"; }
        public String unsubscribe() { return "如需停止接收此邮件，请打开下面的链接。"; }
    }
}
