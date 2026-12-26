import SwiftUI

/// 가입 1단계. 주소만 받고 링크를 메일로. 가입 여부는 알려 주지 않음(규칙 15)
struct SignUpView: View {
    @State private var email = ""
    @State private var sending = false
    /// 링크를 보낸 주소. 보낸 뒤 칸을 고쳐도 안내는 보낸 주소로
    @State private var sentTo: String?
    @State private var errorMessage: String?
    @State private var social: [SocialProvider] = []

    var body: some View {
        OdoForm {
            if let sentTo {
                Section {
                    Label("\(sentTo) 로 가입 링크를\u{00A0}보냈습니다.\n메일의 링크를 열어 비밀번호와 닉네임을 정하면 가입이\u{00A0}끝납니다.", systemImage: "envelope.badge")
                } footer: {
                    Text("메일이 오지 않으면 스팸함을 확인하거나 잠시 뒤 다시 요청해\u{00A0}주세요.")
                }
            }

            Section {
                TextField("이메일", text: $email)
                    .keyboardType(.emailAddress)
                    .textContentType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
            } footer: {
                FormError(message: errorMessage)
            }

            Section {
                Button(sentTo == email.trimmed ? "다시 보내기" : "가입 링크 받기", action: send)
                    .disabled(email.trimmed.isEmpty || sending)
                    .submitRow()
            } footer: {
                SignUpAgreement()
            }

            if !social.isEmpty {
                Section {
                    SocialLoginButtons(providers: social, title: \.startTitle)
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets())
                }
            }
        }
        .navigationTitle("회원가입")
        .task { social = await SocialAPI.available() }
    }

    private func send() {
        sending = true
        errorMessage = nil
        Task {
            defer { sending = false }
            let address = email.trimmed
            do throws(APIError) {
                try await AuthAPI.requestSignUp(.init(email: address, language: AppLanguage.chosen.rawValue))
                sentTo = address
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 가입 2단계. 메일 링크로 열림. 비밀번호는 링크를 연 뒤에 받음(가입 전 탈취 방지)
struct SignUpCompleteView: View {
    let token: String

    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss

    @State private var nickname = ""
    @State private var password = ""
    @State private var confirm = ""
    @State private var saving = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    TextField("닉네임", text: $nickname)
                        .textContentType(.nickname)
                    SecureField("비밀번호", text: $password)
                        .textContentType(.newPassword)
                    SecureField("비밀번호 확인", text: $confirm)
                        .textContentType(.newPassword)
                } footer: {
                    VStack(alignment: .leading) {
                        PasswordHint(password: password)
                        if !confirm.isEmpty && confirm != password {
                            Text("두 비밀번호가 다릅니다.").foregroundStyle(Odo.destructive)
                        }
                        FormError(message: errorMessage)
                    }
                }

                Section {
                    Button("가입 완료", action: submit)
                        .disabled(!PasswordHint.isValid(password) || confirm != password || nickname.trimmed.isEmpty || saving)
                    .submitRow()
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
                try await auth.signUp(DevicePreferences.signUp(token: token, password: password, nickname: nickname.trimmed))
                dismiss()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 비밀번호 규칙 안내. 8자 이상, UTF-8 72바이트 이하(BCrypt 한계)
struct PasswordHint: View {
    let password: String

    static func isValid(_ password: String) -> Bool {
        password.count >= 8 && password.utf8.count <= Limits.maxPasswordBytes
    }

    var body: some View {
        let bytes = password.utf8.count
        if bytes > Limits.maxPasswordBytes {
            Text("비밀번호가 너무 깁니다 (\(bytes)/\(Limits.maxPasswordBytes)바이트, 한글은 글자당 3바이트)")
                .foregroundStyle(Odo.destructive)
        } else {
            Text("8자 이상")
        }
    }
}
