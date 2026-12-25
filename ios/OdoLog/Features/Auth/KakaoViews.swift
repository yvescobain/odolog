import SwiftUI

/// 카카오 버튼과 그 결과(실패 안내·처음 온 사람의 닉네임 시트). 로그인·가입 화면 공용
struct KakaoLoginButton: View {
    let title: LocalizedStringKey

    @Environment(AuthStore.self) private var auth

    @State private var working = false
    /// 누른 뒤 창이 뜨기까지의 표시. 버튼을 끄지는 않음
    @State private var opening = false
    @State private var choosingNickname = false
    @State private var errorMessage: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 12) {
                Hairline()
                Text("또는")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .fixedSize()
                Hairline()
            }
            if let errorMessage {
                ErrorBox(message: errorMessage)
            }
            // 색·말풍선·12pt 모서리는 카카오가 정한 버튼 모양
            Button(action: start) {
                HStack(spacing: 8) {
                    KakaoBubble()
                        .fill(.black)
                        .frame(width: 18, height: 18)
                        .accessibilityHidden(true)
                    Text(title)
                        .type(.body)
                        .fontWeight(.medium)
                        .foregroundStyle(Odo.onKakao)
                }
                .padding(.horizontal, 20)
                .frame(maxWidth: .infinity, minHeight: 48)
                .background(Odo.kakao, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .opacity(opening || working ? 0.6 : 1)
            .disabled(working)
        }
        .sheet(isPresented: $choosingNickname) {
            KakaoSignUpView().tint(Odo.primary)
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
            switch await KakaoWindow.open() {
            case let .ticket(ticket): await finish(ticket)
            // 스스로 닫은 창이라 알리지 않음
            case .cancelled: break
            case .busy: errorMessage = String(localized: "로그인 시도가 너무\u{00A0}많습니다.\n10분 뒤 다시 시도해\u{00A0}주세요.", bundle: .app)
            case .failed: errorMessage = Self.failed
            }
        }
    }

    private func finish(_ ticket: KakaoTicket) async {
        working = true
        defer { working = false }
        do throws(APIError) {
            let response = try await KakaoAPI.login(ticket)
            switch (response.outcome, response.user) {
            case let ("LOGGED_IN", user?): auth.enter(user)
            case ("SIGNUP_REQUIRED", _): choosingNickname = true
            case ("EMAIL_REQUIRED", _):
                errorMessage = String(localized: "카카오계정에 인증된 이메일이 없어 로그인할 수\u{00A0}없습니다.\n카카오에서 이메일을 인증하거나 이메일로 가입해\u{00A0}주세요.", bundle: .app)
            case ("LINKED_TO_ANOTHER", _):
                errorMessage = String(localized: "같은 이메일의 계정이 이미 다른 카카오계정과 연결되어\u{00A0}있습니다.\n이메일과 비밀번호로 로그인해\u{00A0}주세요.", bundle: .app)
            default: errorMessage = Self.failed
            }
        } catch {
            errorMessage = error.displayMessage
        }
    }

    private static var failed: String {
        String(localized: "카카오로 로그인하지\u{00A0}못했습니다.\n잠시 뒤 다시 시도해\u{00A0}주세요.", bundle: .app)
    }
}

/// 카카오로 처음 온 사람. 닉네임만 정하면 계정이 생기고 그대로 로그인
private struct KakaoSignUpView: View {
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
                let user = try await KakaoAPI.signUp(DevicePreferences.kakaoSignUp(nickname: nickname.trimmed))
                dismiss()
                auth.enter(user)
            } catch {
                errorMessage = error.code == "SIGNUP_LINK_INVALID"
                    ? String(localized: "카카오 확인이\u{00A0}만료되었습니다.\n이 창을 닫고 카카오 버튼을 다시 눌러\u{00A0}주세요.", bundle: .app)
                    : error.displayMessage
            }
        }
    }
}

/// 내 정보의 카카오 연결·끊기
struct KakaoLinkView: View {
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
                    Text(linked
                        ? "카카오계정과 연결되어\u{00A0}있습니다."
                        : "연결하면 카카오 버튼으로도 이 계정에 로그인할 수\u{00A0}있습니다.\n카카오계정의 이메일이 달라도\u{00A0}됩니다.")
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
                            Button("카카오 연결하기", action: link)
                                .disabled(password.isEmpty || working)
                                .submitRow()
                        }
                    }
                } else {
                    Section {
                        NavigationLink("비밀번호 정하기") { SetPasswordView(email: user.email) }
                    } footer: {
                        Text("비밀번호가 없어 카카오로만 로그인할 수\u{00A0}있습니다.\n연결을 끊으려면 먼저 비밀번호를 정해\u{00A0}주세요.")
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
        .navigationTitle("카카오 로그인")
        .task { if linked == nil { await load() } }
    }

    private func load() async {
        errorMessage = nil
        do throws(APIError) {
            linked = try await KakaoAPI.isLinked()
        } catch .cancelled {
            return
        } catch {
            errorMessage = error.displayMessage
        }
    }

    /// 비밀번호를 먼저 확인. 틀렸으면 카카오에 다녀오기 전에 앎
    private func link() {
        run { () async throws(APIError) in
            try await KakaoAPI.confirmPassword(password)
            // 창이 떠 있는 동안은 버튼을 끄지 않음(KakaoLoginButton 과 같은 이유)
            working = false
            switch await KakaoWindow.open() {
            case let .ticket(ticket):
                working = true
                switch try await KakaoAPI.link(ticket).outcome {
                case "LINKED":
                    linked = true
                    notice = String(localized: "카카오를\u{00A0}연결했습니다.\n다음부터 카카오 버튼으로 로그인할 수\u{00A0}있습니다.", bundle: .app)
                case "TAKEN":
                    errorMessage = String(localized: "이 카카오계정은 이미 다른 오도로그 계정과 연결되어\u{00A0}있습니다.", bundle: .app)
                case "ANOTHER":
                    linked = true
                    errorMessage = String(localized: "이 계정은 이미 다른 카카오계정과 연결되어\u{00A0}있습니다.", bundle: .app)
                default: errorMessage = Self.failed
                }
            case .cancelled: break
            case .busy: errorMessage = String(localized: "로그인 시도가 너무\u{00A0}많습니다.\n10분 뒤 다시 시도해\u{00A0}주세요.", bundle: .app)
            case .failed: errorMessage = Self.failed
            }
        }
    }

    private func unlink() {
        run { () async throws(APIError) in
            try await KakaoAPI.unlink(password)
            linked = false
            notice = String(localized: "카카오 연결을\u{00A0}끊었습니다.\n이메일이 같은 카카오계정으로 로그인하면 다시\u{00A0}연결됩니다.", bundle: .app)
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

    private static var failed: String {
        String(localized: "카카오를 연결하지\u{00A0}못했습니다.\n다시 시도해\u{00A0}주세요.", bundle: .app)
    }
}

/// 카카오로만 가입한 계정. 재설정 메일로 첫 비밀번호를 정함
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
                Text("카카오로 가입해 아직 비밀번호가\u{00A0}없습니다.")
            } footer: {
                VStack(alignment: .leading) {
                    Text("메일로 받은 링크에서\u{00A0}정합니다.\n정하고 나면 모든 기기에서 로그아웃되고 카카오 연결도\u{00A0}끊깁니다.\n카카오계정의 이메일이 같으면 다음 카카오 로그인 때 다시\u{00A0}연결됩니다.")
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

/// 카카오 말풍선. 웹 KakaoLoginButton 의 24×24 경로와 같은 좌표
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
