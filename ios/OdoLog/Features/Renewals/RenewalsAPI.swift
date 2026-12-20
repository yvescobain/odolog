import Foundation

/// 날짜로 돌아오는 일의 종류. 서버 RenewalKind 와 같은 순서
enum RenewalKind: String, CaseIterable, Identifiable {
    case inspection = "INSPECTION"
    case insurance = "INSURANCE"
    case tax = "TAX"
    case other = "OTHER"

    var id: String { rawValue }

    var name: String {
        switch self {
        case .inspection: return String(localized: "정기검사", bundle: .app)
        case .insurance: return String(localized: "보험 만기", bundle: .app)
        case .tax: return String(localized: "자동차세", bundle: .app)
        case .other: return String(localized: "기타", bundle: .app)
        }
    }

    var symbol: String {
        switch self {
        case .inspection: return "checkmark.seal"
        case .insurance: return "shield"
        case .tax: return "building.columns"
        case .other: return "calendar"
        }
    }

    /// 종류를 고를 때 채우는 흔한 반복(개월). 기타는 비움
    var defaultRepeat: Int? {
        switch self {
        case .inspection: return 24
        case .insurance, .tax: return 12
        case .other: return nil
        }
    }

    /// 화면 이름. 기타는 붙인 이름, 나머지는 종류(이름이 있으면 뒤에). 웹 renewalText 와 같은 규칙
    static func title(kind raw: String, name: String?) -> String {
        guard let kind = RenewalKind(rawValue: raw) else { return name ?? raw }
        if kind == .other, let name { return name }
        guard let name else { return kind.name }
        return "\(kind.name) · \(name)"
    }

    /// 남은(지난) 날. 마감일 당일은 오늘 마감, 단위는 홈 다가오는 정비와 같게(정확한 날은 행의 마감일)
    static func remaining(_ days: Int, _ f: Formatter) -> String {
        if days == 0 { return String(localized: "오늘 마감", bundle: .app) }
        return days > 0
            ? String(localized: "\(f.duration(days: days)) 남음", bundle: .app)
            : String(localized: "\(f.duration(days: -days)) 지남", bundle: .app)
    }
}

nonisolated struct RenewalResponse: Decodable, Identifiable, Hashable {
    let id: String
    /// 서버 enum 문자열. 모르는 값도 해독되게
    let kind: String
    let name: String?
    let dueDate: String
    /// nil 이면 한 번뿐
    let repeatMonths: Int?
    let overdue: Bool
    let dueSoon: Bool
    /// 지났으면 음수
    let remainingDays: Int
}

/// 등록·수정 공용. 수정도 전체 교체라 칸 넷을 늘 함께
nonisolated struct RenewalRequest: Encodable {
    let kind: String
    let name: String?
    let dueDate: String
    let repeatMonths: Int?
}

enum RenewalsAPI {
    private static func base(_ vehicleId: String) -> String {
        "/api/vehicles/\(vehicleId)/renewals"
    }

    /// 마감 이른 순. 페이지 없음
    static func list(_ vehicleId: String) async throws(APIError) -> [RenewalResponse] {
        try await APIClient.shared.get(base(vehicleId))
    }

    static func register(_ vehicleId: String, _ request: RenewalRequest) async throws(APIError) -> RenewalResponse {
        try await APIClient.shared.post(base(vehicleId), body: request)
    }

    static func update(_ vehicleId: String, _ renewalId: String, _ request: RenewalRequest) async throws(APIError) -> RenewalResponse {
        try await APIClient.shared.patch("\(base(vehicleId))/\(renewalId)", body: request)
    }

    /// 했음. 반복이면 다음 마감으로, 한 번뿐이면 사라짐
    /// seenDueDate 는 화면이 본 마감일(yyyy-MM-dd). 그사이 넘어갔으면 409. 연타·재시도가 두 주기를 넘기지 않게
    static func complete(_ vehicleId: String, _ renewalId: String, seenDueDate: String) async throws(APIError) {
        try await APIClient.shared.send("POST", "\(base(vehicleId))/\(renewalId)/complete?dueDate=\(seenDueDate)")
    }

    static func delete(_ vehicleId: String, _ renewalId: String) async throws(APIError) {
        try await APIClient.shared.send("DELETE", "\(base(vehicleId))/\(renewalId)")
    }
}
