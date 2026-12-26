import Foundation

/// 서버 주소. 시뮬레이터의 localhost 는 이 맥
enum APIConfig {
    #if DEBUG
    // ODOLOG_API_BASE_URL 로 바꿀 수 있음(실제 폰은 맥의 IP, 화면 확인은 테스트 서버)
    static let baseURL = ProcessInfo.processInfo.environment["ODOLOG_API_BASE_URL"].flatMap(URL.init(string:))
        ?? URL(string: "http://localhost:8080")!
    #else
    static let baseURL = URL(string: "https://odolog.dev")!
    #endif

    /// 웹 화면 주소(약관 등). 운영은 화면과 API 가 같은 호스트, 개발은 Vite 서버
    #if DEBUG
    static let webURL = ProcessInfo.processInfo.environment["ODOLOG_WEB_BASE_URL"].flatMap(URL.init(string:))
        ?? URL(string: "http://localhost:5173")!
    #else
    static let webURL = baseURL
    #endif
}

/// 서버 요청 래퍼. 웹의 shared/api/client.ts 대응
/// 세션은 JSESSIONID 쿠키, CSRF 는 XSRF-TOKEN 쿠키 값을 헤더로 되돌림(double submit)
final class APIClient {
    static let shared = APIClient()

    /// 요청 본문 상한(바이트). 백엔드 InputLimits.MAX_BODY_BYTES
    static let maxBodyBytes = 10 * 1024 * 1024

    private static let csrfCookie = "XSRF-TOKEN"
    private static let csrfHeader = "X-XSRF-TOKEN"
    /// 백엔드 IdempotencyKey
    private static let saveKeyHeader = "Idempotency-Key"

    /// 세션 만료가 아닌 401 을 내는 요청. 웹 client.ts 와 같은 목록
    private static let ownUnauthorized: Set<String> = [
        "POST /api/users/login",
        "GET /api/users/me",
        "DELETE /api/users/me",
        "PATCH /api/users/me/password",
        "PATCH /api/users/password-reset",
        "POST /api/users",
        "POST /api/users/me/email-change",
        "POST /api/users/email-change/confirm",
        "POST /api/auth/kakao/signup",
        "POST /api/auth/kakao/link",
        "DELETE /api/auth/kakao/link",
        "POST /api/auth/google/signup",
        "POST /api/auth/google/link",
        "DELETE /api/auth/google/link",
    ]

    /// 요청이 기기를 떠나지 못한 실패. 시간 초과·도중 끊김은 서버에 닿았을 수 있어 빠짐
    private static let neverSent: Set<URLError.Code> = [
        .notConnectedToInternet, .dataNotAllowed, .internationalRoamingOff,
        .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed,
    ]

    /// 세션 만료 콜백. AuthStore 가 등록
    var onUnauthorized: (() -> Void)?

    private let session: URLSession
    private let cookies: HTTPCookieStorage
    private let encoder = JSONEncoder()
    private let decoder = JSONDecoder()

    init(cookies: HTTPCookieStorage = .shared) {
        let config = URLSessionConfiguration.default
        config.httpCookieStorage = cookies
        config.httpCookieAcceptPolicy = .always
        config.httpShouldSetCookies = true
        config.timeoutIntervalForRequest = 20
        self.cookies = cookies
        self.session = URLSession(configuration: config)
    }

    // MARK: - JSON

    func get<T: Decodable>(_ path: String) async throws(APIError) -> T {
        try decode(await send("GET", path, body: nil))
    }

    /// saveKey 는 새 기록의 번호. 같은 번호로 다시 보내도 서버에 한 건
    func post<T: Decodable>(_ path: String, body: (any Encodable)? = nil, saveKey: String? = nil) async throws(APIError) -> T {
        try decode(await send("POST", path, body: try encode(body), saveKey: saveKey))
    }

    func patch<T: Decodable>(_ path: String, body: (any Encodable)? = nil) async throws(APIError) -> T {
        try decode(await send("PATCH", path, body: try encode(body)))
    }

    /// 본문을 돌려주는 삭제
    func delete<T: Decodable>(_ path: String) async throws(APIError) -> T {
        try decode(await send("DELETE", path, body: nil))
    }

    /// 204 응답용
    func send(_ method: String, _ path: String, json body: (any Encodable)? = nil) async throws(APIError) {
        _ = try await send(method, path, body: try encode(body))
    }

    // MARK: - 날 바이트(내보내기·가져오기)

    func getData(_ path: String) async throws(APIError) -> Data {
        try await send("GET", path, body: nil)
    }

    func post<T: Decodable>(_ path: String, rawJSON: Data) async throws(APIError) -> T {
        try decode(await send("POST", path, body: rawJSON))
    }

    // MARK: - 사진(JPEG 바이트)

    /// 본문이 JPEG 그대로인 POST
    func post<T: Decodable>(_ path: String, jpeg: Data) async throws(APIError) -> T {
        try decode(await send("POST", path, body: jpeg, contentType: "image/jpeg"))
    }

    /// 사진 내용. Accept 가 JSON 이면 서버가 406 으로 거절
    func getImage(_ path: String) async throws(APIError) -> Data {
        try await send("GET", path, body: nil, accept: "image/jpeg")
    }

    // MARK: - 내부

    private func send(_ method: String, _ path: String, body: Data?,
                      contentType: String = "application/json", accept: String = "application/json",
                      saveKey: String? = nil) async throws(APIError) -> Data {
        do {
            return try await sendOnce(method, path, body: body, contentType: contentType, accept: accept, saveKey: saveKey)
        } catch .server(403, let error) where error?.code == "CSRF_REJECTED" && method != "GET" {
            // 첫 쓰기 요청엔 토큰 쿠키가 없음. 거절 응답이 쿠키를 발급하므로 한 번만 재시도
            do {
                return try await sendOnce(method, path, body: body, contentType: contentType, accept: accept, saveKey: saveKey)
            } catch .server(403, let retried) where retried?.code == "CSRF_REJECTED" {
                #if DEBUG
                // http 개발 서버가 Secure 쿠키를 주면 URLSession 이 쿠키를 안 실어 보냄
                print("CSRF_REJECTED 반복. 백엔드에 SPRING_PROFILES_ACTIVE=dev 가 빠졌는지 확인(쿠키 secure)")
                #endif
                throw .server(status: 403, body: retried)
            }
        }
    }

    private func sendOnce(_ method: String, _ path: String, body: Data?,
                          contentType: String, accept: String, saveKey: String?) async throws(APIError) -> Data {
        // appending(path:) 는 ? 를 %3F 로 바꿔 쿼리가 깨짐. 문자열로 이어 붙임
        guard let url = URL(string: APIConfig.baseURL.absoluteString + path) else {
            throw .server(status: 400, body: nil)
        }

        var request = URLRequest(url: url)
        request.httpMethod = method
        // 오류 응답은 Accept 와 무관하게 JSON
        request.setValue(accept == "application/json" ? accept : "\(accept), application/json", forHTTPHeaderField: "Accept")

        if let body {
            request.setValue(contentType, forHTTPHeaderField: "Content-Type")
            request.httpBody = body
        }

        if let saveKey {
            request.setValue(saveKey, forHTTPHeaderField: Self.saveKeyHeader)
        }

        if let token = csrfToken() {
            request.setValue(token, forHTTPHeaderField: Self.csrfHeader)
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            if Task.isCancelled || (error as? URLError)?.code == .cancelled {
                throw .cancelled
            }
            if let code = (error as? URLError)?.code, Self.neverSent.contains(code) {
                throw .offline
            }
            throw .network
        }

        guard let http = response as? HTTPURLResponse else {
            throw .network
        }

        guard (200..<300).contains(http.statusCode) else {
            let error = try? decoder.decode(ErrorResponse.self, from: data)
            if http.statusCode == 401 && isSessionExpired(method, path, code: error?.code) {
                onUnauthorized?()
            }
            throw .server(status: http.statusCode, body: error)
        }

        return data
    }

    /// 웹 client.ts 의 isSessionExpired 와 같은 판정. GET /me 는 늘 제외
    private func isSessionExpired(_ method: String, _ path: String, code: String?) -> Bool {
        let bare = path.split(separator: "?", maxSplits: 1).first.map(String.init) ?? path
        let key = "\(method) \(bare)"
        if !Self.ownUnauthorized.contains(key) {
            return true
        }
        return key != "GET /api/users/me" && code == "LOGIN_REQUIRED"
    }

    private func encode(_ body: (any Encodable)?) throws(APIError) -> Data? {
        guard let body else { return nil }
        do {
            return try encoder.encode(body)
        } catch {
            throw .server(status: 400, body: nil)
        }
    }

    private func decode<T: Decodable>(_ data: Data) throws(APIError) -> T {
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            #if DEBUG
            print("응답 해독 실패 \(T.self): \(error)")
            #endif
            // 서버와 앱의 모양이 어긋남. 서버 오류와 같게 취급
            throw .server(status: 500, body: nil)
        }
    }

    private func csrfToken() -> String? {
        cookies.cookies(for: APIConfig.baseURL)?
            .first { $0.name == Self.csrfCookie }?
            .value
    }

    /// 금방 끊긴 요청만 한 번 더. 앱을 막 켰거나 다른 앱에 다녀온 직후에는 쥐고 있던 연결이 죽어 있을 수 있음
    /// 두 번 닿아도 괜찮은 요청에만
    func retryingOnce<T>(_ request: () async throws(APIError) -> T) async throws(APIError) -> T {
        let started = ContinuousClock.now
        do {
            return try await request()
        } catch {
            // 시간 초과(20초)까지 기다린 실패는 다시 기다리게 하지 않음
            guard error.isConnectionProblem, ContinuousClock.now - started < .seconds(5) else { throw error }
        }
        try? await Task.sleep(for: .milliseconds(700))
        return try await request()
    }

    /// 로그아웃·탈퇴 뒤 남은 세션 쿠키 제거
    func clearSessionCookie() {
        cookies.cookies(for: APIConfig.baseURL)?
            .filter { $0.name == "JSESSIONID" }
            .forEach(cookies.deleteCookie)
    }
}

/// 본문 없는 응답 자리
nonisolated struct NoContent: Decodable {}

/// 백엔드 PageResponse
nonisolated struct Page<T: Decodable>: Decodable {
    let items: [T]
    let page: Int
    let size: Int
    let totalElements: Int
    let totalPages: Int
    let hasNext: Bool
}

extension Page: Sendable where T: Sendable {}
