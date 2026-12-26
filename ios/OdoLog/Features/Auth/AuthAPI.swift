import Foundation

/// 백엔드 user DTO 대응. 백엔드 변경 시 함께 수정
nonisolated struct UserResponse: Codable, Equatable {
    let email: String
    let nickname: String
    // 문자열 그대로. 서버에 새 값이 생겨도 옛 앱이 해독에 실패하지 않게
    let language: String
    let timeZone: String
    let currency: String
    let unitSystem: String
    /// 주 1회 정비 알림 메일. 옛 서버면 없음
    var reminderEmail: Bool? = nil
    /// 캐릭터 모양(NONE 은 숨김)·색. 옛 서버면 없음
    var companionShape: String? = nil
    var companionColor: String? = nil
    /// 외부 로그인으로만 가입했으면 false. 옛 서버면 없음
    var passwordSet: Bool? = nil
}

nonisolated struct LoginRequest: Encodable {
    let email: String
    let password: String
}

/// 언어는 메일의 언어
nonisolated struct SignUpVerificationRequest: Encodable {
    let email: String
    let language: String
}

/// 주소는 링크의 토큰이 정함. 설정 넷은 기기에서 추정
nonisolated struct SignUpRequest: Encodable {
    let token: String
    let password: String
    let nickname: String
    let language: String?
    let timeZone: String?
    let currency: String?
    let unitSystem: String?
}

nonisolated struct PasswordResetRequest: Encodable {
    let email: String
}

nonisolated struct PasswordResetConfirmRequest: Encodable {
    let token: String
    let newPassword: String
}

nonisolated struct EmailChangeConfirmRequest: Encodable {
    let token: String
}

/// 회원 관련 엔드포인트
enum AuthAPI {
    /// 세션 복구용. 401 이 정상 응답
    static func fetchMe() async throws(APIError) -> UserResponse {
        try await APIClient.shared.get("/api/users/me")
    }

    static func login(_ request: LoginRequest) async throws(APIError) -> UserResponse {
        try await APIClient.shared.post("/api/users/login", body: request)
    }

    static func logout() async throws(APIError) {
        try await APIClient.shared.send("POST", "/api/users/logout")
    }

    /// 204. 가입 여부와 무관
    static func requestSignUp(_ request: SignUpVerificationRequest) async throws(APIError) {
        try await APIClient.shared.send("POST", "/api/users/signup-verification", json: request)
    }

    /// 링크의 토큰으로 가입 완료. 서버가 세션까지 만듦
    static func signUp(_ request: SignUpRequest) async throws(APIError) -> UserResponse {
        try await APIClient.shared.post("/api/users", body: request)
    }

    /// 204. 가입 여부와 무관
    static func requestPasswordReset(_ request: PasswordResetRequest) async throws(APIError) {
        try await APIClient.shared.send("POST", "/api/users/password-reset", json: request)
    }

    /// 204. 성공 시 토큰 즉시 만료
    static func confirmPasswordReset(_ request: PasswordResetConfirmRequest) async throws(APIError) {
        try await APIClient.shared.send("PATCH", "/api/users/password-reset", json: request)
    }

    /// 204. 로그인과 무관. 서버가 그 사용자의 다른 세션을 끊음(이 기기의 세션은 남김)
    static func confirmEmailChange(_ request: EmailChangeConfirmRequest) async throws(APIError) {
        try await APIClient.shared.send("POST", "/api/users/email-change/confirm", json: request)
    }
}

/// 가입 때 기기에서 읽는 초기 설정(웹 preferences.ts). 지역이 표에 없으면 서버 기본값
enum DevicePreferences {
    private static let regions: [String: (currency: String, units: UnitSystem)] = [
        "KR": ("KRW", .kmPerL), "JP": ("JPY", .kmPerL), "CN": ("CNY", .lPer100km),
        "TW": ("TWD", .kmPerL), "HK": ("HKD", .lPer100km), "SG": ("SGD", .lPer100km),
        "US": ("USD", .mpgUS), "GB": ("GBP", .mpgUK), "CA": ("CAD", .lPer100km),
        "AU": ("AUD", .lPer100km), "NZ": ("NZD", .lPer100km), "IE": ("EUR", .lPer100km),
    ]

    private static var regional: (currency: String, units: UnitSystem)? {
        Locale.current.region.flatMap { regions[$0.identifier] }
    }

    static func signUp(token: String, password: String, nickname: String) -> SignUpRequest {
        SignUpRequest(
            token: token,
            password: password,
            nickname: nickname,
            language: AppLanguage.chosen.rawValue,
            timeZone: TimeZone.current.identifier,
            currency: regional?.currency,
            unitSystem: regional?.units.rawValue
        )
    }

    static func socialSignUp(nickname: String) -> SocialSignUpRequest {
        SocialSignUpRequest(
            nickname: nickname,
            language: AppLanguage.chosen.rawValue,
            timeZone: TimeZone.current.identifier,
            currency: regional?.currency,
            unitSystem: regional?.units.rawValue
        )
    }
}
