import Foundation

/// 언어. 백엔드 Language 대응
nonisolated enum AppLanguage: String, CaseIterable, Identifiable {
    case ko = "KO", en = "EN", ja = "JA", zh = "ZH"

    var id: String { rawValue }

    /// 자기 글자로 적은 이름
    var nativeName: String {
        switch self {
        case .ko: return "한국어"
        case .en: return "English"
        case .ja: return "日本語"
        case .zh: return "简体中文"
        }
    }

    var localeIdentifier: String {
        switch self {
        case .ko: return "ko_KR"
        case .en: return "en_US"
        case .ja: return "ja_JP"
        case .zh: return "zh_CN"
        }
    }

    /// 기기 언어 → 앱 언어. 목록 밖은 영어
    static var device: AppLanguage {
        let code = Locale.current.language.languageCode?.identifier ?? "en"
        return [ "ko": .ko, "en": .en, "ja": .ja, "zh": .zh ][code] ?? .en
    }
}

/// 숫자·금액·날짜·거리·연비 표기(웹의 f). 사용자 설정을 따름
struct Formatter {
    let locale: Locale
    let units: UnitSystem
    let currency: String
    let timeZone: TimeZone

    init(user: UserResponse) {
        language = AppLanguage(rawValue: user.language) ?? .ko
        locale = Locale(identifier: language.localeIdentifier)
        units = UnitSystem(server: user.unitSystem)
        currency = user.currency
        timeZone = TimeZone(identifier: user.timeZone) ?? .current
    }

    func number(_ value: Double, digits: Int = 0) -> String {
        value.formatted(.number.locale(locale).precision(.fractionLength(digits)))
    }

    func count(_ value: Int) -> String {
        value.formatted(.number.locale(locale))
    }

    /// 남은(지난) 양. 지났으면 지난 기준만, 아니면 둘 다 "또는" 으로. 홈 다가오는 정비와 차량 상세가 같은 문구(웹 remainingText)
    func remaining(overdue: Bool, km: Int?, days: Int?) -> String {
        if overdue {
            var parts: [String] = []
            if let km, km < 0 { parts.append(distance(-km)) }
            if let days, days < 0 { parts.append(duration(days: -days)) }
            return parts.isEmpty ? String(localized: "오늘이 교환 시점", bundle: .app) : String(localized: "\(parts.joined(separator: " · ")) 지남", bundle: .app)
        }
        var parts: [String] = []
        if let km { parts.append(distance(km)) }
        if let days { parts.append(duration(days: days)) }
        guard !parts.isEmpty else { return "" }
        return String(localized: "\(parts.joined(separator: String(localized: " 또는 ", bundle: .app))) 남음", bundle: .app)
    }

    /// 날 수를 읽기 쉬운 단위로. 2주 미만은 일, 두 달 미만은 주, 2년 미만은 개월(웹 readableDuration). 홈 정비·일정이 같은 규칙
    func duration(days: Int) -> String {
        if days < 14 { return String(localized: "\(count(days))일", bundle: .app) }
        if days < 60 { return String(localized: "\(count(Int((Double(days) / 7).rounded())))주", bundle: .app) }
        let months = Int((Double(days) / 30.44).rounded())
        if months < 24 { return String(localized: "\(count(months))개월", bundle: .app) }
        // 반올림이 24개월에 닿는 716~729일도 2년(웹과 같음)
        return String(localized: "\(count(max(2, days / 365)))년", bundle: .app)
    }

    let language: AppLanguage

    /// 한국어·일본어·중국어는 붙여 씀(45,000km), 영어는 띄움(45,000 mi). 웹 withUnit
    func withUnit(_ value: String, _ unit: String) -> String {
        language == .en ? "\(value) \(unit)" : "\(value)\(unit)"
    }

    /// km 저장값 → 화면 단위 정수(단위 없음). 히어로 숫자용
    func distanceNumber(_ km: Int) -> String {
        number(Units.fromKm(Double(km), units))
    }

    /// km 저장값 → "12,345km" / "7,671 mi"
    func distance(_ km: Int) -> String {
        withUnit(distanceNumber(km), units.distanceUnit)
    }

    func liters(_ liters: Double) -> String {
        "\(number(Units.fromLiters(liters, units), digits: 2)) \(units.volumeUnit)"
    }

    func efficiency(_ kmPerLiter: Double, digits: Int = 1) -> String {
        "\(efficiencyNumber(kmPerLiter, digits: digits)) \(units.efficiencyUnit)"
    }

    /// 충전량. kWh 는 단위 체계와 무관
    func kwh(_ kwh: Double) -> String {
        "\(number(kwh, digits: 2)) kWh"
    }

    func electricEfficiency(_ kmPerKwh: Double, digits: Int = 1) -> String {
        let value = Units.fromKmPerKwh(kmPerKwh, units)
        return "\(value.isFinite ? number(value, digits: digits) : "—") \(units.electricEfficiencyUnit)"
    }

    /// 계산 불가(L/100km 에서 0)는 —
    func efficiencyNumber(_ kmPerLiter: Double, digits: Int = 1) -> String {
        let value = Units.fromKmPerLiter(kmPerLiter, units)
        return value.isFinite ? number(value, digits: digits) : "—"
    }

    /// 자기 나라 돈을 자기 말로 볼 때만 숫자 뒤 글자(50,000원 · 8,000円). 그 밖은 기호
    private func nativeUnit(_ code: String) -> String? {
        if language == .ko && code == "KRW" { return "원" }
        if language == .ja && code == "JPY" { return "円" }
        return nil
    }

    /// 최소 단위 금액 → 그 통화 표기
    func money(_ minor: Int, currency code: String? = nil) -> String {
        let code = code ?? currency
        if let unit = nativeUnit(code) { return "\(count(minor))\(unit)" }
        let digits = Money.fractionDigits(code)
        return Money.fromMinor(minor, code)
            .formatted(.currency(code: code).locale(locale).precision(.fractionLength(digits)))
    }

    /// 1km 에 든 최소 단위 금액 → 화면 거리 단위당 금액. 마일이면 1마일에 든 금액
    func costPerDistance(_ minorPerKm: Double, currency code: String? = nil) -> String {
        money(Units.clampedInt(minorPerKm / Units.fromKm(1, units)), currency: code)
    }

    /// 히어로 숫자와 작은 단위를 따로 그릴 때
    func moneyParts(_ minor: Int, currency code: String? = nil) -> (value: String, unit: String) {
        let code = code ?? currency
        return (number(Money.fromMinor(minor, code), digits: Money.fractionDigits(code)), nativeUnit(code) ?? code)
    }

    /// 차트 눈금. 1만 아래는 줄이지 않음(1,873 을 1.9천으로 적으면 눈금과 값이 어긋남)
    func compact(_ value: Double) -> String {
        guard abs(value) >= 10_000 else { return number(value) }
        return value.formatted(.number.notation(.compactName).locale(locale).precision(.fractionLength(0...1)))
    }

    /// "2026-12-14" → 지역 표기
    func date(_ value: String) -> String {
        guard let date = DateOnly.date(from: value, timeZone: timeZone) else { return value }
        var style = Date.FormatStyle(date: .numeric, time: .omitted).locale(locale)
        style.timeZone = timeZone
        return date.formatted(style)
    }

    /// 월·일만. 좁은 차트 눈금용
    func shortDate(_ value: String) -> String {
        guard let date = DateOnly.date(from: value, timeZone: timeZone) else { return value }
        var style = Date.FormatStyle().month(.defaultDigits).day(.defaultDigits).locale(locale)
        style.timeZone = timeZone
        return date.formatted(style)
    }

    func month(_ value: String) -> String {
        guard let date = DateOnly.date(from: value + "-01", timeZone: timeZone) else { return value }
        var style = Date.FormatStyle().month(.abbreviated).locale(locale)
        style.timeZone = timeZone
        return date.formatted(style)
    }

    /// 사용자 시간대의 오늘(UserToday 와 같은 기준)
    var today: Date { Date() }

    var todayString: String { DateOnly.string(from: Date(), timeZone: timeZone) }
}

/// "YYYY-MM-DD" 와 Date 사이. 사용자 시간대의 그날 0시로
enum DateOnly {
    static func calendar(_ timeZone: TimeZone) -> Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        return calendar
    }

    static func date(from value: String, timeZone: TimeZone) -> Date? {
        let parts = value.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar(timeZone).date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    static func string(from date: Date, timeZone: TimeZone) -> String {
        let c = calendar(timeZone).dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}

/// 입력칸 문자열 → 숫자. 천 단위 공백 허용
enum NumberInput {
    /// 숫자 자판의 소수점은 기기 지역을 따름(독일 지역이면 쉼표)
    static func parse(_ text: String, decimalSeparator: String? = Locale.current.decimalSeparator) -> Double? {
        let cleaned = text
            .trimmingCharacters(in: .whitespaces)
            .replacingOccurrences(of: " ", with: "")
        guard !cleaned.isEmpty else { return nil }
        // 쉼표가 소수점인 지역에서만 쉼표 하나를 소수점으로(점은 천 단위), 그 밖의 쉼표는 천 단위(붙여 넣은 12,345)
        let commaIsDecimal = decimalSeparator == "," && cleaned.filter { $0 == "," }.count == 1
        let normalized = commaIsDecimal
            ? cleaned.replacingOccurrences(of: ".", with: "").replacingOccurrences(of: ",", with: ".")
            : cleaned.replacingOccurrences(of: ",", with: "")
        return Double(normalized)
    }

    /// 입력칸 초기값. 쉼표 없이, 불필요한 0 없이
    static func text(_ value: Double, digits: Int) -> String {
        let formatted = String(format: "%.\(digits)f", value)
        guard digits > 0 else { return formatted }
        var trimmed = formatted
        while trimmed.hasSuffix("0") { trimmed.removeLast() }
        if trimmed.hasSuffix(".") { trimmed.removeLast() }
        return trimmed
    }
}
