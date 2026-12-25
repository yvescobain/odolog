import AuthenticationServices
import CryptoKit
import SwiftUI

nonisolated struct KakaoStatus: Decodable {
    let enabled: Bool
    /// 앱용 흐름을 아는 서버인지. 옛 서버면 없음, 누르면 웹 화면에 갇히므로 버튼을 숨김
    let app: Bool?
}

nonisolated struct KakaoLinkStatus: Decodable {
    let linked: Bool
}

nonisolated struct KakaoPasswordRequest: Encodable {
    let currentPassword: String
}

/// 로그인 창에서 받은 교환권과 시작할 때 해시만 보낸 원래 값
nonisolated struct KakaoTicket: Encodable {
    let ticket: String
    let verifier: String
}

/// outcome 은 문자열 그대로. 모르는 값은 실패로
nonisolated struct KakaoAppResponse: Decodable {
    let outcome: String
    let user: UserResponse?
}

nonisolated struct KakaoSignUpRequest: Encodable {
    let nickname: String
    let language: String?
    let timeZone: String?
    let currency: String?
    let unitSystem: String?
}

enum KakaoAPI {
    /// 버튼을 보일지. 묻지 못하면 숨김
    static func isAvailable() async -> Bool {
        let status: KakaoStatus? = try? await APIClient.shared.get("/api/auth/kakao")
        return status?.enabled == true && status?.app == true
    }

    static func login(_ ticket: KakaoTicket) async throws(APIError) -> KakaoAppResponse {
        // 교환권은 한 번짜리라 두 번 닿아도 로그인이 겹치지 않음
        try await APIClient.shared.retryingOnce { () async throws(APIError) in
            try await APIClient.shared.post("/api/auth/kakao/app/login", body: ticket)
        }
    }

    /// 처음 온 사람의 가입 완료. 서버가 세션까지 만듦
    static func signUp(_ request: KakaoSignUpRequest) async throws(APIError) -> UserResponse {
        try await APIClient.shared.post("/api/auth/kakao/signup", body: request)
    }

    static func isLinked() async throws(APIError) -> Bool {
        let status: KakaoLinkStatus = try await APIClient.shared.get("/api/auth/kakao/link")
        return status.linked
    }

    /// 연결 전 비밀번호 확인. 응답의 주소는 웹용이라 쓰지 않음
    static func confirmPassword(_ password: String) async throws(APIError) {
        try await APIClient.shared.send("POST", "/api/auth/kakao/link", json: KakaoPasswordRequest(currentPassword: password))
    }

    static func link(_ ticket: KakaoTicket) async throws(APIError) -> KakaoAppResponse {
        try await APIClient.shared.retryingOnce { () async throws(APIError) in
            try await APIClient.shared.post("/api/auth/kakao/app/link", body: ticket)
        }
    }

    static func unlink(_ password: String) async throws(APIError) {
        try await APIClient.shared.send("DELETE", "/api/auth/kakao/link", json: KakaoPasswordRequest(currentPassword: password))
    }
}

/// 시스템 로그인 창으로 카카오에 다녀오기. 앱은 카카오 비밀번호를 볼 수 없음
/// 창의 쿠키는 앱과 따로라 결과를 odolog://kakao 주소로 받음
enum KakaoWindow {
    enum Result {
        case ticket(KakaoTicket)
        case cancelled
        case busy
        case failed
    }

    static func open(_ session: WebAuthenticationSession) async -> Result {
        // 교환권이 다른 앱으로 새도 이 값 없이는 못 씀
        let verifier = SymmetricKey(size: .bits256).withUnsafeBytes { hex($0) }
        let challenge = hex(SHA256.hash(data: Data(verifier.utf8)))
        guard let start = URL(string: APIConfig.baseURL.absoluteString + "/api/auth/kakao/start?app=" + challenge) else {
            return .failed
        }

        // 키보드가 열린 채 창을 띄우면 돌아온 화면 아래가 키보드 높이만큼 빈 채로 남음
        if UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) {
            try? await Task.sleep(for: .milliseconds(400))
        }

        do {
            let back = try await session.authenticate(using: start, callbackURLScheme: "odolog")
            let query = URLComponents(url: back, resolvingAgainstBaseURL: false)?.queryItems ?? []
            if let ticket = query.first(where: { $0.name == "ticket" })?.value {
                return .ticket(KakaoTicket(ticket: ticket, verifier: verifier))
            }
            switch query.first(where: { $0.name == "result" })?.value {
            case "cancelled": return .cancelled
            case "busy": return .busy
            default: return .failed
            }
        } catch {
            return (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin ? .cancelled : .failed
        }
    }

    private static func hex(_ bytes: some Sequence<UInt8>) -> String {
        bytes.map { String(format: "%02x", $0) }.joined()
    }
}
