import SwiftUI

/// 재설정 링크 요청. 가입 여부와 무관하게 같은 안내
struct ForgotPasswordView: View {
    @State private var email = ""
    @State private var sending = false
    @State private var sent = false
    @State private var errorMessage: String?

    var body: some View {
        OdoForm {
            if sent {
                Section {
                    Label("가입된 주소라면 비밀번호 재설정 링크를\u{00A0}보냈습니다.\n링크는 30분 동안 쓸 수\u{00A0}있습니다.", systemImage: "envelope.badge")
                }
            }

            Section {
                TextField("이메일", text: $email)
                    .keyboardType(.emailAddress)
                    .textContentType(.username)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
            } footer: {
                FormError(message: errorMessage)
            }

            Section {
                Button(sent ? "다시 보내기" : "재설정 링크 받기", action: send)
                    .disabled(email.trimmed.isEmpty || sending)
                    .submitRow()
            }
        }
        .navigationTitle("비밀번호 재설정")
    }

    private func send() {
        sending = true
        errorMessage = nil
        Task {
            defer { sending = false }
            do throws(APIError) {
                try await AuthAPI.requestPasswordReset(.init(email: email.trimmed))
                sent = true
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 메일 링크로 열리는 새 비밀번호 칸. 성공하면 모든 세션이 끊김
struct ResetPasswordView: View {
    let token: String

    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss

    @State private var password = ""
    @State private var confirm = ""
    @State private var saving = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    SecureField("새 비밀번호", text: $password)
                        .textContentType(.newPassword)
                    SecureField("새 비밀번호 확인", text: $confirm)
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
                    Button("비밀번호 바꾸기", action: submit)
                        .disabled(!PasswordHint.isValid(password) || confirm != password || saving)
                    .submitRow()
                }
            }
            .navigationTitle("새 비밀번호")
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
                try await AuthAPI.confirmPasswordReset(.init(token: token, newPassword: password))
                // 서버가 모든 세션을 끊음. 이 기기도 다시 로그인
                auth.endLocally(notice: .passwordReset)
                dismiss()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}
