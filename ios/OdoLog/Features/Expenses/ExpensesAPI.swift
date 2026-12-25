import Foundation

/// 지출 종류. 서버 ExpenseCategory 와 같은 순서
enum ExpenseCategory: String, CaseIterable, Identifiable {
    case insurance = "INSURANCE"
    case tax = "TAX"
    case inspection = "INSPECTION"
    case finance = "FINANCE"
    case parking = "PARKING"
    case toll = "TOLL"
    case wash = "WASH"
    case fine = "FINE"
    case accessory = "ACCESSORY"
    case other = "OTHER"

    var id: String { rawValue }

    var name: String {
        switch self {
        case .insurance: return String(localized: "보험", bundle: .app)
        case .tax: return String(localized: "자동차세", bundle: .app)
        case .inspection: return String(localized: "검사", bundle: .app)
        case .finance: return String(localized: "할부·리스", bundle: .app)
        case .parking: return String(localized: "주차", bundle: .app)
        case .toll: return String(localized: "통행료", bundle: .app)
        case .wash: return String(localized: "세차", bundle: .app)
        case .fine: return String(localized: "과태료", bundle: .app)
        case .accessory: return String(localized: "용품", bundle: .app)
        case .other: return String(localized: "기타", bundle: .app)
        }
    }

    var symbol: String {
        switch self {
        case .insurance: return "shield"
        case .tax: return "building.columns"
        case .inspection: return "checkmark.seal"
        case .finance: return "creditcard"
        case .parking: return "parkingsign"
        case .toll: return "road.lanes"
        case .wash: return "drop"
        case .fine: return "exclamationmark.triangle"
        case .accessory: return "bag"
        case .other: return "receipt"
        }
    }

    /// 서버 문자열의 화면 이름. 모르는 값은 그대로
    static func name(of raw: String) -> String {
        ExpenseCategory(rawValue: raw)?.name ?? raw
    }
}

nonisolated struct ExpenseResponse: Decodable, Identifiable, Hashable {
    let id: String
    /// 서버 enum 문자열. 모르는 값도 해독되게
    let category: String
    /// 통화의 최소 단위. 지출은 늘 있음
    let amount: Int
    let currency: String
    let expenseDate: String
    let memo: String?
}

nonisolated struct ExpenseRegisterRequest: Codable {
    let category: String
    let amount: Int
    let expenseDate: String
    let memo: String?
}

/// 보낸 칸만 바꿈. 메모는 빈 문자열이 비움
nonisolated struct ExpenseUpdateRequest: Encodable {
    var category: String?
    var amount: Int?
    var expenseDate: String?
    var memo: String?
}

enum ExpensesAPI {
    private static func base(_ vehicleId: String) -> String {
        "/api/vehicles/\(vehicleId)/expenses"
    }

    /// 정렬은 서버 기본값(날짜 내림차순)
    static func list(_ vehicleId: String, page: Int, size: Int = 20) async throws(APIError) -> Page<ExpenseResponse> {
        try await APIClient.shared.get("\(base(vehicleId))?page=\(page)&size=\(size)")
    }

    static func register(_ vehicleId: String, _ request: ExpenseRegisterRequest, saveKey: String) async throws(APIError) -> ExpenseResponse {
        try await APIClient.shared.post(base(vehicleId), body: request, saveKey: saveKey)
    }

    static func update(_ vehicleId: String, _ expenseId: String, _ request: ExpenseUpdateRequest) async throws(APIError) -> ExpenseResponse {
        try await APIClient.shared.patch("\(base(vehicleId))/\(expenseId)", body: request)
    }

    static func delete(_ vehicleId: String, _ expenseId: String) async throws(APIError) {
        try await APIClient.shared.send("DELETE", "\(base(vehicleId))/\(expenseId)")
    }
}
