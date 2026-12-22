import Foundation

/// 보낸 칸만 변경
nonisolated struct UpdateProfileRequest: Encodable {
    var nickname: String?
    var language: String?
    var timeZone: String?
    var currency: String?
    var unitSystem: String?
    var reminderEmail: Bool?
    var companionShape: String?
    var companionColor: String?
}

nonisolated struct ChangePasswordRequest: Encodable {
    let currentPassword: String
    let newPassword: String
}

/// 새 주소로 확인 링크. 링크를 열어야 바뀜
nonisolated struct EmailChangeRequest: Encodable {
    let newEmail: String
    let currentPassword: String
}

/// 본인 재확인용 비밀번호. URL 이 아니라 본문에
nonisolated struct WithdrawRequest: Encodable {
    let password: String
}

/// 복원 결과
nonisolated struct AccountRestoreResult: Decodable {
    let addedVehicles: Int
    let addedMaintenanceRecords: Int
    let addedFuelRecords: Int
    let mergedVehicles: Int
    let skippedRecords: Int
    let addedServiceIntervals: Int
    let addedExpenses: Int
    /// 옛 서버에는 없음
    let addedRenewals: Int?
}

enum AccountAPI {
    static func updateProfile(_ request: UpdateProfileRequest) async throws(APIError) -> UserResponse {
        try await APIClient.shared.patch("/api/users/me", body: request)
    }

    static func changePassword(_ request: ChangePasswordRequest) async throws(APIError) {
        try await APIClient.shared.send("PATCH", "/api/users/me/password", json: request)
    }

    /// 204. 새 주소가 가입돼 있든 아니든 같은 응답
    static func requestEmailChange(_ request: EmailChangeRequest) async throws(APIError) {
        try await APIClient.shared.send("POST", "/api/users/me/email-change", json: request)
    }

    /// 내보낸 JSON 그대로. 앱이 모양을 해석하지 않음
    static func export() async throws(APIError) -> Data {
        try await APIClient.shared.getData("/api/users/me/export")
    }

    /// 파일의 vehicles·customServiceTypes 만 보냄. 사용자 정보는 서버가 받지 않음
    static func restore(_ json: Data) async throws(APIError) -> AccountRestoreResult {
        try await APIClient.shared.post("/api/users/me/restore", rawJSON: json)
    }

    static func withdraw(_ request: WithdrawRequest) async throws(APIError) {
        try await APIClient.shared.send("DELETE", "/api/users/me", json: request)
    }
}
