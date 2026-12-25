import Foundation
import Observation

/// 로그인 상태. 웹의 AuthContext 대응
@Observable
final class AuthStore {
    enum State: Equatable {
        case checking
        case unreachable
        case loggedOut
        case loggedIn(UserResponse)
    }

    /// 로그인 화면 위의 안내
    enum Notice: Equatable {
        case sessionEnded
        case passwordReset
        case withdrawn
    }

    private(set) var state: State = .checking {
        didSet {
            if let user { OfflineCache.save(user) }
        }
    }
    var notice: Notice?
    /// 로그인 화면에 미리 채울 주소. 다른 기기에서 비밀번호를 정한 직후만
    private(set) var emailHint: String?
    /// 연결 없이 마지막 계정으로 들어온 상태. 세션이 살아 있는지 아직 모름
    private(set) var provisional = false

    var user: UserResponse? {
        if case let .loggedIn(user) = state { return user }
        return nil
    }

    init(client: APIClient = .shared) {
        // 다른 곳에서 세션이 끊기면 로그인 화면으로
        client.onUnauthorized = { [weak self] in
            guard let self, self.user != nil else { return }
            self.endLocally(notice: .sessionEnded)
        }
    }

    /// 앱 기동 시 세션 복구. 쿠키가 남아 있으면 로그인 상태로
    /// 서버에 닿지 못하면 마지막 계정으로 들어감(새 기록을 기기에 적을 수 있게)
    func restore() async {
        state = .checking
        do {
            let user = try await APIClient.shared.retryingOnce { () async throws(APIError) in try await AuthAPI.fetchMe() }
            state = .loggedIn(user)
            provisional = false
        } catch .network, .offline {
            if let cached = OfflineCache.user {
                provisional = true
                state = .loggedIn(cached)
            } else {
                state = .unreachable
            }
        } catch {
            state = .loggedOut
        }
    }

    /// 연결이 돌아오면 세션을 확인. 화면은 그대로 두고 끊겼을 때만 로그인 화면으로
    func confirmIfProvisional() async {
        guard provisional, user != nil else { return }
        do {
            let fresh = try await AuthAPI.fetchMe()
            provisional = false
            state = .loggedIn(fresh)
        } catch .network, .offline, .cancelled {
            return
        } catch {
            if error.status == 401 { endLocally(notice: .sessionEnded) }
        }
    }

    func login(email: String, password: String) async throws(APIError) {
        enter(try await AuthAPI.login(LoginRequest(email: email, password: password)))
    }

    /// 가입 완료. 서버가 세션까지 만듦
    func signUp(_ request: SignUpRequest) async throws(APIError) {
        enter(try await AuthAPI.signUp(request))
    }

    /// 서버가 세션을 만들어 준 뒤. 카카오 로그인·가입도 여기로
    func enter(_ user: UserResponse) {
        notice = nil
        emailHint = nil
        provisional = false
        state = .loggedIn(user)
    }

    /// 설정·닉네임 변경 결과 반영
    func update(_ user: UserResponse) {
        state = .loggedIn(user)
    }

    /// 서버 실패와 무관하게 화면은 로그아웃
    func logout() async {
        try? await AuthAPI.logout()
        endLocally(notice: nil)
    }

    /// 메일 링크로 비밀번호를 정했는지. 정하면 서버가 이 세션도 끊으므로 401 로 앎
    func confirmPasswordSet(email: String) async -> Bool {
        do {
            _ = try await AuthAPI.fetchMe()
            return false
        } catch {
            guard error.status == 401, user != nil else { return false }
        }
        endLocally(notice: .passwordReset)
        emailHint = email
        return true
    }

    /// 탈퇴·재설정처럼 서버가 이미 세션을 끊은 경우
    func endLocally(notice: Notice?) {
        APIClient.shared.clearSessionCookie()
        ServiceReminders.clear()
        WidgetSync.clear()
        QuickActions.clear()
        OfflineCache.clear()
        provisional = false
        emailHint = nil
        self.notice = notice
        state = .loggedOut
    }
}
