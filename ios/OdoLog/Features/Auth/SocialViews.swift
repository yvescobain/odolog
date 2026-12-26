import SwiftUI

/// '또는' 줄과 쓸 수 있는 외부 로그인 버튼. 로그인·가입 화면 공용
struct SocialLoginButtons: View {
    let providers: [SocialProvider]
    let title: KeyPath<SocialProvider, String>

    var body: some View {
        VStack(spacing: 12) {
            HStack(spacing: 12) {
                Hairline()
                Text("또는")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .fixedSize()
                Hairline()
            }
            .padding(.bottom, 6)
            // 이 화면에서 언어를 바꾸면 순서도 따라감
            ForEach(SocialProvider.ordered.filter(providers.contains)) { SocialLoginButton(provider: $0, title: $0[keyPath: title]) }
        }
    }
}

/// 버튼 하나와 그 결과(실패 안내·처음 온 사람의 닉네임 시트)
private struct SocialLoginButton: View {
    let provider: SocialProvider
    let title: String

    @Environment(AuthStore.self) private var auth

    @State private var working = false
    /// 누른 뒤 창이 뜨기까지의 표시. 버튼을 끄지는 않음
    @State private var opening = false
    @State private var choosingNickname = false
    @State private var errorMessage: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let errorMessage {
                ErrorBox(message: errorMessage)
            }
            Button(action: start) {
                HStack(spacing: 8) {
                    mark
                        .frame(width: 18, height: 18)
                        .accessibilityHidden(true)
                    Text(verbatim: title)
                        .type(.body)
                        .fontWeight(.medium)
                        .foregroundStyle(provider == .kakao ? Odo.onKakao : Odo.onGoogle)
                }
                .padding(.horizontal, 20)
                .frame(maxWidth: .infinity, minHeight: 48)
                .background(provider == .kakao ? Odo.kakao : Odo.google, in: shape)
                .overlay {
                    if provider == .google { shape.strokeBorder(Odo.googleBorder, lineWidth: 1) }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .opacity(opening || working ? 0.6 : 1)
            .disabled(working)
        }
        .sheet(isPresented: $choosingNickname) {
            SocialSignUpView(provider: provider).tint(Odo.primary)
        }
    }

    /// 색·기호·12pt 모서리는 카카오와 구글이 정한 버튼 모양
    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 12, style: .continuous) }

    @ViewBuilder private var mark: some View {
        switch provider {
        case .kakao: KakaoBubble().fill(.black)
        case .google: Image(.googleMark).resizable()
        }
    }

    /// 창이 떠 있는 동안은 버튼을 끄지 않음. 시스템이 닫혔다고 알려 주지 않으면 영영 못 누름
    private func start() {
        errorMessage = nil
        // 시트가 거절돼 값만 켜져 있으면 다시 켜도 안 뜸
        choosingNickname = false
        opening = true
        Task {
            try? await Task.sleep(for: .seconds(2))
            opening = false
        }
        Task {
            switch await SocialWindow.open(provider) {
            case let .ticket(ticket): await finish(ticket)
            // 스스로 닫은 창이라 알리지 않음
            case .cancelled: break
            case .busy: errorMessage = String(localized: "로그인 시도가 너무\u{00A0}많습니다.\n10분 뒤 다시 시도해\u{00A0}주세요.", bundle: .app)
            case .failed: errorMessage = provider.failed
            }
        }
    }

    private func finish(_ ticket: SocialTicket) async {
        working = true
        defer { working = false }
        do throws(APIError) {
            let response = try await SocialAPI.login(provider, ticket)
            switch (response.outcome, response.user) {
            case let ("LOGGED_IN", user?): auth.enter(user)
            case ("SIGNUP_REQUIRED", _): choosingNickname = true
            case ("EMAIL_REQUIRED", _):
                errorMessage = provider.emailRequired
            case ("LINKED_TO_ANOTHER", _):
                errorMessage = provider.linkedToAnother
            default: errorMessage = provider.failed
            }
        } catch {
            errorMessage = error.displayMessage
        }
    }
}

/// 외부 로그인으로 처음 온 사람. 닉네임만 정하면 계정이 생기고 그대로 로그인
private struct SocialSignUpView: View {
    let provider: SocialProvider

    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss

    @State private var nickname = ""
    @State private var saving = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    TextField("닉네임", text: $nickname)
                        .textContentType(.nickname)
                } header: {
                    Text("닉네임만 정하면 바로\u{00A0}시작합니다.")
                        .textCase(nil)
                } footer: {
                    VStack(alignment: .leading) {
                        Text("비밀번호는 만들지\u{00A0}않습니다.\n필요하면 가입한 뒤 내 정보에서 정할 수\u{00A0}있습니다.")
                        FormError(message: errorMessage)
                    }
                }

                Section {
                    Button("가입 완료", action: submit)
                        .disabled(nickname.trimmed.isEmpty || nickname.trimmed.utf16.count > Limits.maxNicknameLength || saving)
                        .submitRow()
                } footer: {
                    SignUpAgreement()
                }
            }
            .navigationTitle("가입 마치기")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("닫기") { dismiss() }
                }
            }
        }
    }

    private func submit() {
        saving = true
        errorMessage = nil
        Task {
            defer { saving = false }
            do throws(APIError) {
                let user = try await SocialAPI.signUp(provider, DevicePreferences.socialSignUp(nickname: nickname.trimmed))
                dismiss()
                auth.enter(user)
            } catch {
                errorMessage = error.code == "SIGNUP_LINK_INVALID"
                    ? provider.expired
                    : error.displayMessage
            }
        }
    }
}

/// 내 정보의 외부 로그인 연결·끊기
struct SocialLinkView: View {
    let provider: SocialProvider
    let user: UserResponse

    /// nil 이면 아직 모름
    @State private var linked: Bool?
    @State private var password = ""
    @State private var working = false
    @State private var notice: String?
    @State private var errorMessage: String?

    private var hasPassword: Bool { user.passwordSet != false }

    var body: some View {
        OdoForm {
            if let linked {
                Section {
                    Text(verbatim: linked ? provider.linked : provider.unlinkedNow)
                } footer: {
                    if let notice { Text(notice) }
                }

                if hasPassword {
                    Section {
                        SecureField("현재 비밀번호", text: $password)
                            .textContentType(.password)
                    } footer: {
                        VStack(alignment: .leading) {
                            if linked { Text("끊으면 다른 기기의 로그인도 함께\u{00A0}끊깁니다.") }
                            FormError(message: errorMessage)
                        }
                    }
                    Section {
                        if linked {
                            Button("연결 끊기", role: .destructive, action: unlink)
                                .disabled(password.isEmpty || working)
                                .submitRow(role: .destructive)
                        } else {
                            Button(provider.linkAction, action: link)
                                .disabled(password.isEmpty || working)
                                .submitRow()
                        }
                    }
                } else {
                    Section {
                        NavigationLink("비밀번호 정하기") { SetPasswordView(email: user.email) }
                    } footer: {
                        Text("비밀번호가 없어 연결을 바꿀 수\u{00A0}없습니다.\n먼저 비밀번호를 정해\u{00A0}주세요.")
                    }
                }
            } else if let errorMessage {
                Section {
                    FormError(message: errorMessage)
                    Button("다시 시도") { Task { await load() } }
                }
            } else {
                Section { ProgressView().frame(maxWidth: .infinity) }
            }
        }
        .navigationTitle(provider.linkTitle)
        .task { if linked == nil { await load() } }
    }

    private func load() async {
        errorMessage = nil
        do throws(APIError) {
            linked = try await SocialAPI.isLinked(provider)
        } catch .cancelled {
            return
        } catch {
            errorMessage = error.displayMessage
        }
    }

    /// 비밀번호를 먼저 확인. 틀렸으면 그쪽에 다녀오기 전에 앎
    private func link() {
        run { () async throws(APIError) in
            try await SocialAPI.confirmPassword(provider, password)
            // 창이 떠 있는 동안은 버튼을 끄지 않음(SocialLoginButton 과 같은 이유)
            working = false
            switch await SocialWindow.open(provider) {
            case let .ticket(ticket):
                working = true
                switch try await SocialAPI.link(provider, ticket).outcome {
                case "LINKED":
                    linked = true
                    notice = provider.justLinked
                case "TAKEN":
                    errorMessage = provider.taken
                case "ANOTHER":
                    linked = true
                    errorMessage = provider.another
                default: errorMessage = provider.linkFailed
                }
            case .cancelled: break
            case .busy: errorMessage = String(localized: "로그인 시도가 너무\u{00A0}많습니다.\n10분 뒤 다시 시도해\u{00A0}주세요.", bundle: .app)
            case .failed: errorMessage = provider.linkFailed
            }
        }
    }

    private func unlink() {
        run { () async throws(APIError) in
            try await SocialAPI.unlink(provider, password)
            linked = false
            notice = provider.justUnlinked
        }
    }

    private func run(_ work: @escaping () async throws(APIError) -> Void) {
        working = true
        notice = nil
        errorMessage = nil
        Task {
            defer {
                working = false
                password = ""
            }
            do throws(APIError) {
                try await work()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 외부 로그인으로만 가입한 계정. 재설정 메일로 첫 비밀번호를 정함
/// 비밀번호를 묻는 화면(이메일 변경·탈퇴) 대신에도 이 화면
struct SetPasswordView: View {
    let email: String
    /// 다른 일을 하려다 온 경우의 안내
    var isRequired = false

    @Environment(AuthStore.self) private var auth
    @State private var sending = false
    @State private var sent = false
    @State private var errorMessage: String?

    var body: some View {
        OdoForm {
            if sent {
                Section {
                    Label("비밀번호를 정하는 링크를 \(email) 주소로\u{00A0}보냈습니다.\n30분 안에 열어\u{00A0}주세요.", systemImage: "envelope.badge")
                }
            }
            Section {
                if isRequired {
                    Text("본인 확인에 비밀번호가\u{00A0}필요합니다.\n먼저 비밀번호를 정해\u{00A0}주세요.")
                }
                Text("간편 로그인으로 가입해 아직 비밀번호가\u{00A0}없습니다.")
            } footer: {
                VStack(alignment: .leading) {
                    Text("메일로 받은 링크에서\u{00A0}정합니다.\n정하고 나면 모든 기기에서 로그아웃되고 간편 로그인 연결도\u{00A0}끊깁니다.\n그 계정의 이메일이 같으면 다음에 같은 버튼으로 로그인할 때 다시\u{00A0}연결됩니다.")
                    FormError(message: errorMessage)
                }
            }
            Section {
                Button("비밀번호 정하는 링크 받기", action: send)
                    .disabled(sending)
                    .submitRow()
            }
        }
        .navigationTitle("비밀번호 정하기")
        // 링크를 PC 에서 열어 정해도 이 화면이 바로 따라가게. 앱이 뒤에 있는 동안은 멈춰 있다가 돌아오면 이어짐
        .task(id: sent) {
            guard sent else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(4))
                if await auth.confirmPasswordSet(email: email) { return }
            }
        }
    }

    private func send() {
        sending = true
        sent = false
        errorMessage = nil
        Task {
            defer { sending = false }
            do throws(APIError) {
                try await AuthAPI.requestPasswordReset(.init(email: email))
                sent = true
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 카카오 말풍선. 웹 SocialLoginButtons 의 24×24 경로와 같은 좌표
private struct KakaoBubble: Shape {
    nonisolated func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: 12, y: 3))
        path.addCurve(to: CGPoint(x: 2, y: 10.9), control1: CGPoint(x: 6.48, y: 3), control2: CGPoint(x: 2, y: 6.54))
        path.addCurve(to: CGPoint(x: 6.67, y: 17.57), control1: CGPoint(x: 2, y: 13.7), control2: CGPoint(x: 3.86, y: 16.17))
        path.addLine(to: CGPoint(x: 5.71, y: 21.09))
        path.addCurve(to: CGPoint(x: 6.25, y: 21.47), control1: CGPoint(x: 5.63, y: 21.4), control2: CGPoint(x: 5.98, y: 21.65))
        path.addLine(to: CGPoint(x: 10.45, y: 18.68))
        path.addCurve(to: CGPoint(x: 12, y: 18.8), control1: CGPoint(x: 10.96, y: 18.73), control2: CGPoint(x: 11.47, y: 18.8))
        path.addCurve(to: CGPoint(x: 22, y: 10.9), control1: CGPoint(x: 17.52, y: 18.8), control2: CGPoint(x: 22, y: 15.26))
        path.addCurve(to: CGPoint(x: 12, y: 3), control1: CGPoint(x: 22, y: 6.54), control2: CGPoint(x: 17.52, y: 3))
        path.closeSubpath()
        return path.applying(CGAffineTransform(scaleX: rect.width / 24, y: rect.height / 24))
    }
}
