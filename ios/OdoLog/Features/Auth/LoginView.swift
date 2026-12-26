import SwiftUI

struct LoginView: View {
    @Environment(AuthStore.self) private var auth

    @State private var email = ""
    @State private var password = ""
    @State private var submitting = false
    @State private var errorMessage: String?
    @State private var social: [SocialProvider] = []

    private var canSubmit: Bool {
        !email.trimmed.isEmpty && !password.isEmpty && !submitting
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 40) {
                    // 웹 AuthLayout 의 왼쪽 칸. 폰은 위로
                    VStack(alignment: .leading, spacing: 24) {
                        HStack {
                            GaugeMark(size: 36)
                            Spacer()
                            PreLoginControls()
                        }
                        Text("정비할 때,\n놓치지\u{00A0}마세요.")
                            .font(.system(size: 30, weight: .semibold))
                            .tracking(-1.2)
                            .foregroundStyle(Odo.strong)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    PageHeader(title: String(localized: "로그인", bundle: .app), description: String(localized: "기록해 둔 차량을 이어서\u{00A0}관리합니다.", bundle: .app)) {
                        EmptyView()
                    }

                    if let notice = auth.notice {
                        Label(noticeText(notice), systemImage: "info.circle")
                            .type(.caption)
                            .foregroundStyle(Odo.foreground)
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Odo.sunken, in: RoundedRectangle(cornerRadius: Radius.field, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: Radius.field, style: .continuous).strokeBorder(Odo.border, lineWidth: 1))
                    }

                    VStack(alignment: .leading, spacing: 18) {
                        FieldBox(label: "이메일") {
                            TextField("you@example.com", text: $email)
                                .keyboardType(.emailAddress)
                                .textContentType(.username)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .submitLabel(.next)
                        }
                        FieldBox(label: "비밀번호") {
                            SecureField("", text: $password)
                                .textContentType(.password)
                                .submitLabel(.go)
                                .onSubmit(submit)
                        }
                        if let errorMessage {
                            ErrorBox(message: errorMessage)
                        }
                        Button(action: submit) {
                            Text(submitting ? "로그인 중…" : "로그인")
                        }
                        .buttonStyle(.primary(.regular, fullWidth: true))
                        .disabled(!canSubmit)
                        .padding(.top, 6)

                        if !social.isEmpty {
                            SocialLoginButtons(providers: social, title: \.loginTitle)
                                .padding(.top, 2)
                        }
                    }

                    VStack(alignment: .leading, spacing: 4) {
                        NavigationLink("계정이 없으신가요? 회원가입") { SignUpView() }
                        NavigationLink("비밀번호를 잊으셨나요?") { ForgotPasswordView() }
                    }
                    .buttonStyle(.ghost(.small))
                    .padding(.leading, -14)
                }
                .padding(.horizontal, 24)
                .padding(.top, 32)
                .padding(.bottom, 40)
                .readableWidth(WideLayout.narrow)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Odo.background)
            .toolbar(.hidden, for: .navigationBar)
            .onAppear { if email.isEmpty, let hint = auth.emailHint { email = hint } }
            .task { social = await SocialAPI.available() }
        }
    }

    private func noticeText(_ notice: AuthStore.Notice) -> String {
        switch notice {
        case .sessionEnded:
            return String(localized: "로그인이 끝났습니다.\n다른 곳에서 비밀번호를 바꿨거나 오래 쓰지 않으면 이렇게\u{00A0}됩니다.\n다시 로그인해 주세요.", bundle: .app)
        case .passwordReset:
            return String(localized: "비밀번호를 바꿨습니다.\n새 비밀번호로 로그인해\u{00A0}주세요.", bundle: .app)
        case .withdrawn:
            return String(localized: "탈퇴했습니다.\n그동안 이용해 주셔서\u{00A0}감사합니다.", bundle: .app)
        }
    }

    /// "카카오 또는 구글"
    private var socialNames: String {
        let names = SocialProvider.ordered.filter(social.contains).map(\.name)
        let locale = Locale(identifier: AppLanguage.chosen.localeIdentifier)
        return names.formatted(ListFormatStyle<StringStyle, [String]>.list(type: .or).locale(locale))
    }

    private func submit() {
        guard canSubmit else { return }
        submitting = true
        errorMessage = nil

        Task {
            defer { submitting = false }
            do throws(APIError) {
                try await auth.login(email: email.trimmed, password: password)
            } catch {
                // 가입 여부와 무관하게 같은 안내. 가려서 말하면 계정이 있다는 것까지 알려 줌
                errorMessage = error.code == "LOGIN_FAILED" && !social.isEmpty
                    ? error.displayMessage + "\n" + String(localized: "\(socialNames)로 가입했다면 그 버튼으로 로그인해\u{00A0}주세요.", bundle: .app)
                    : error.displayMessage
            }
        }
    }
}
