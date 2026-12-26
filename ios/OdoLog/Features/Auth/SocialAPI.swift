import CryptoKit
import UIKit

nonisolated struct SocialStatus: Decodable {
    let enabled: Bool
    /// 앱용 흐름을 아는 서버인지. 옛 서버면 없음, 누르면 웹 화면에 갇히므로 버튼을 숨김
    let app: Bool?
}

nonisolated struct SocialLinkStatus: Decodable {
    let linked: Bool
}

nonisolated struct SocialPasswordRequest: Encodable {
    let currentPassword: String
}

/// 로그인 창에서 받은 교환권과 시작할 때 해시만 보낸 원래 값
nonisolated struct SocialTicket: Encodable {
    let ticket: String
    let verifier: String
}

/// outcome 은 문자열 그대로. 모르는 값은 실패로
nonisolated struct SocialAppResponse: Decodable {
    let outcome: String
    let user: UserResponse?
}

nonisolated struct SocialSignUpRequest: Encodable {
    let nickname: String
    let language: String?
    let timeZone: String?
    let currency: String?
    let unitSystem: String?
}

enum SocialAPI {
    /// 쓸 수 있는 곳. 화면 언어에 맞춘 순서
    static func available() async -> [SocialProvider] {
        async let kakao = isAvailable(.kakao)
        async let google = isAvailable(.google)
        let on: [SocialProvider: Bool] = await [.kakao: kakao, .google: google]
        return SocialProvider.ordered.filter { on[$0] == true }
    }

    /// 버튼을 보일지. 묻지 못하면 숨김
    static func isAvailable(_ provider: SocialProvider) async -> Bool {
        let status: SocialStatus? = try? await APIClient.shared.get("\(provider.path)")
        return status?.enabled == true && status?.app == true
    }

    static func login(_ provider: SocialProvider, _ ticket: SocialTicket) async throws(APIError) -> SocialAppResponse {
        // 교환권은 한 번짜리라 두 번 닿아도 로그인이 겹치지 않음
        try await APIClient.shared.retryingOnce { () async throws(APIError) in
            try await APIClient.shared.post("\(provider.path)/app/login", body: ticket)
        }
    }

    /// 처음 온 사람의 가입 완료. 서버가 세션까지 만듦
    static func signUp(_ provider: SocialProvider, _ request: SocialSignUpRequest) async throws(APIError) -> UserResponse {
        try await APIClient.shared.post("\(provider.path)/signup", body: request)
    }

    static func isLinked(_ provider: SocialProvider) async throws(APIError) -> Bool {
        let status: SocialLinkStatus = try await APIClient.shared.get("\(provider.path)/link")
        return status.linked
    }

    /// 연결 전 비밀번호 확인. 응답의 주소는 웹용이라 쓰지 않음
    static func confirmPassword(_ provider: SocialProvider, _ password: String) async throws(APIError) {
        try await APIClient.shared.send("POST", "\(provider.path)/link", json: SocialPasswordRequest(currentPassword: password))
    }

    static func link(_ provider: SocialProvider, _ ticket: SocialTicket) async throws(APIError) -> SocialAppResponse {
        try await APIClient.shared.retryingOnce { () async throws(APIError) in
            try await APIClient.shared.post("\(provider.path)/app/link", body: ticket)
        }
    }

    static func unlink(_ provider: SocialProvider, _ password: String) async throws(APIError) {
        try await APIClient.shared.send("DELETE", "\(provider.path)/link", json: SocialPasswordRequest(currentPassword: password))
    }
}

/// 시스템 로그인 창으로 다녀오기. 앱은 그쪽 비밀번호를 볼 수 없음
/// 창의 쿠키는 앱과 따로라 결과를 odolog://{provider} 주소로 받음
enum SocialWindow {
    enum Result {
        case ticket(SocialTicket)
        case cancelled
        case busy
        case failed
    }

    static func open(_ provider: SocialProvider) async -> Result {
        // 교환권이 다른 앱으로 새도 이 값 없이는 못 씀
        let verifier = SymmetricKey(size: .bits256).withUnsafeBytes { hex($0) }
        let challenge = hex(SHA256.hash(data: Data(verifier.utf8)))
        guard let start = URL(string: APIConfig.baseURL.absoluteString + "\(provider.path)/start?app=" + challenge) else {
            return .failed
        }

        // 키보드가 열린 채 창을 띄우면 돌아온 화면 아래가 키보드 높이만큼 빈 채로 남음
        if UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) {
            try? await Task.sleep(for: .milliseconds(400))
        }

        switch await WebLoginWindow.shared.open(start, callbackScheme: "odolog") {
        case let .success(back):
            let query = URLComponents(url: back, resolvingAgainstBaseURL: false)?.queryItems ?? []
            if let ticket = query.first(where: { $0.name == "ticket" })?.value {
                return .ticket(SocialTicket(ticket: ticket, verifier: verifier))
            }
            switch query.first(where: { $0.name == "result" })?.value {
            case "cancelled": return .cancelled
            case "busy": return .busy
            default: return .failed
            }
        case .failure(.cancelled): return .cancelled
        case .failure(.failed): return .failed
        }
    }

    private static func hex(_ bytes: some Sequence<UInt8>) -> String {
        bytes.map { String(format: "%02x", $0) }.joined()
    }
}
