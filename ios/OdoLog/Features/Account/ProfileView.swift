import SwiftUI
import UserNotifications

/// 내 정보 탭. 계정·설정 넷·비밀번호·내보내기/가져오기·탈퇴
struct ProfileView: View {
    @Environment(AuthStore.self) private var auth
    @State private var social: [SocialProvider] = []

    var body: some View {
        NavigationStack {
            if let user = auth.user {
                OdoForm {
                    // 웹 Page 머리말. 폼 줄이 아니라 바닥 위에
                    Section {
                        PageHeader(eyebrow: String(localized: "계정", bundle: .app), title: String(localized: "내 정보", bundle: .app)) {
                            EmptyView()
                        }
                    }
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 8, leading: 4, bottom: 0, trailing: 4))

                    AccountSection(user: user)
                    PreferencesSection(user: user)
                    AppearanceSection()
                    Section {
                        NavigationLink("캐릭터") { CompanionView() }
                    } footer: {
                        Text("홈에서 정비 상태를 알려 주는 캐릭터의 모양과 색을\u{00A0}고릅니다.")
                    }
                    ReminderSection(user: user)
                    EmailReminderSection(user: user)

                    // 모든 차가 함께 쓰는 종류라 차량 화면이 아니라 계정에
                    Section {
                        NavigationLink("내 정비 종류") { CustomServiceTypesView() }
                    } footer: {
                        Text("목록에 없는 정비를 이름과 주기로 만들어\u{00A0}둡니다.")
                    }

                    Section("보안") {
                        // 외부 로그인으로만 가입했으면 넣을 비밀번호가 없어 정하는 화면으로
                        if user.passwordSet == false {
                            NavigationLink("이메일 주소 변경") { SetPasswordView(email: user.email, isRequired: true) }
                            NavigationLink("비밀번호 정하기") { SetPasswordView(email: user.email) }
                        } else {
                            NavigationLink("이메일 주소 변경") { ChangeEmailView(currentEmail: user.email) }
                            NavigationLink("비밀번호 변경") { ChangePasswordView() }
                        }
                        ForEach(social) { provider in
                            NavigationLink(provider.linkTitle) { SocialLinkView(provider: provider, user: user) }
                        }
                    }

                    DataTransferSection()

                    LegalLinksSection()

                    Section {
                        Button("로그아웃") { Task { await auth.logout() } }
                        NavigationLink("회원 탈퇴") {
                            if user.passwordSet == false {
                                SetPasswordView(email: user.email, isRequired: true)
                            } else {
                                WithdrawView()
                            }
                        }
                        .foregroundStyle(Odo.destructive)
                    }
                }
                .navigationTitle("내 정보")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar(.hidden, for: .navigationBar)
                .task { social = await SocialAPI.available() }
            }
        }
    }
}

private struct AccountSection: View {
    let user: UserResponse
    @Environment(AuthStore.self) private var auth

    @State private var nickname = ""
    @State private var saving = false
    @State private var errorMessage: String?

    var body: some View {
        Section {
            LabeledContent("이메일", value: user.email)
            LabeledContent("닉네임") {
                TextField("닉네임", text: $nickname)
                    .textContentType(.nickname)
                    .multilineTextAlignment(.trailing)
                if nickname.trimmed != user.nickname {
                    Button("저장", action: save)
                        .disabled(nickname.trimmed.isEmpty || nickname.trimmed.utf16.count > Limits.maxNicknameLength || saving)
                }
            }
        } header: {
            Text("계정")
        } footer: {
            FormError(message: errorMessage)
        }
        .onAppear { nickname = user.nickname }
    }

    private func save() {
        saving = true
        errorMessage = nil
        Task {
            defer { saving = false }
            do throws(APIError) {
                let updated = try await AccountAPI.updateProfile(.init(nickname: nickname.trimmed))
                auth.update(updated)
                nickname = updated.nickname
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 언어·단위·통화·시간대. 고르는 즉시 저장
/// 언어가 바뀌면 RootView 가 화면을 새로 그림. 저장 전 상태로 남는 칸이 있으면 그때 사라짐
private struct PreferencesSection: View {
    let user: UserResponse
    @Environment(AuthStore.self) private var auth

    /// 저장 중인 변경. 응답 전에도 고른 값을 보이고, 실패하면 비워져 저장된 값으로 돌아감
    @State private var pending: UpdateProfileRequest?
    @State private var errorMessage: String?

    private var language: Binding<AppLanguage> {
        Binding(
            get: { AppLanguage(rawValue: pending?.language ?? user.language) ?? .ko },
            set: { if $0.rawValue != user.language { save(.init(language: $0.rawValue)) } }
        )
    }

    private var units: Binding<UnitSystem> {
        Binding(
            get: { UnitSystem(server: pending?.unitSystem ?? user.unitSystem) },
            set: { if $0.rawValue != user.unitSystem { save(.init(unitSystem: $0.rawValue)) } }
        )
    }

    private var currency: Binding<String> {
        Binding(
            get: { pending?.currency ?? user.currency },
            set: { if $0 != user.currency { save(.init(currency: $0)) } }
        )
    }

    private var timeZone: Binding<String> {
        Binding(
            get: { pending?.timeZone ?? user.timeZone },
            set: { if $0 != user.timeZone { save(.init(timeZone: $0)) } }
        )
    }

    var body: some View {
        Section {
            Group {
                Picker("언어", selection: language) {
                    ForEach(AppLanguage.allCases) { Text($0.nativeName).tag($0) }
                }
                Picker("단위", selection: units) {
                    ForEach(UnitSystem.allCases) { Text($0.label).tag($0) }
                }
                Picker("통화", selection: currency) {
                    ForEach(currencies, id: \.self) { code in
                        Text(currencyLabel(code)).tag(code)
                    }
                }
                .pickerStyle(.navigationLink)
                Picker("시간대", selection: timeZone) {
                    ForEach(timeZones, id: \.self) { Text($0).tag($0) }
                }
                .pickerStyle(.navigationLink)
            }
            .disabled(pending != nil)
        } header: {
            Text("언어와 단위")
        } footer: {
            VStack(alignment: .leading) {
                Text("통화를 바꿔도 이미 적은 기록의 금액은 그때 통화 그대로\u{00A0}남습니다.\n시간대는 '오늘'과 정비 지남 판정의\u{00A0}기준입니다.")
                FormError(message: errorMessage)
            }
        }
    }

    /// 목록에 없는 저장값도 고를 수 있게 앞에 넣음
    private var currencies: [String] {
        let list = Money.selectableCurrencies
        return list.contains(user.currency) ? list : [user.currency] + list
    }

    private var timeZones: [String] {
        let list = TimeZone.knownTimeZoneIdentifiers.sorted()
        return list.contains(user.timeZone) ? list : [user.timeZone] + list
    }

    private func currencyLabel(_ code: String) -> String {
        let name = Locale(identifier: (AppLanguage(rawValue: user.language) ?? .ko).localeIdentifier)
            .localizedString(forCurrencyCode: code)
        return name.map { "\(code) · \($0)" } ?? code
    }

    private func save(_ request: UpdateProfileRequest) {
        guard pending == nil else { return }
        pending = request
        errorMessage = nil
        Task {
            defer { pending = nil }
            do throws(APIError) {
                auth.update(try await AccountAPI.updateProfile(request))
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 이메일 주소 변경 요청. 새 주소로 보낸 링크를 열어야 바뀌므로 여기서는 사용자 정보를 고치지 않음
struct ChangeEmailView: View {
    let currentEmail: String

    @State private var newEmail = ""
    @State private var password = ""
    @State private var sending = false
    @State private var sentTo: String?
    @State private var errorMessage: String?

    var body: some View {
        OdoForm {
            if let sentTo {
                Section {
                    Label("확인 링크를 \(sentTo) 주소로\u{00A0}보냈습니다.\n24시간 안에 링크를 열면 주소가\u{00A0}바뀝니다.", systemImage: "envelope.badge")
                }
            }

            Section {
                LabeledContent("이메일", value: currentEmail)
                TextField("새 이메일 주소", text: $newEmail)
                    .keyboardType(.emailAddress)
                    .textContentType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                SecureField("현재 비밀번호", text: $password)
                    .textContentType(.password)
            } footer: {
                VStack(alignment: .leading) {
                    Text("새 주소로 보낸 링크를 열어야\u{00A0}바뀝니다.\n지금 주소로도 알림 메일이\u{00A0}갑니다.")
                    FormError(message: errorMessage)
                }
            }

            Section {
                Button("확인 링크 보내기", action: send)
                    .disabled(newEmail.trimmed.isEmpty || password.isEmpty || sending)
                    .submitRow()
            }
        }
        .navigationTitle("이메일 주소 변경")
    }

    private func send() {
        sending = true
        sentTo = nil
        errorMessage = nil
        let address = newEmail.trimmed
        Task {
            defer { sending = false }
            do throws(APIError) {
                try await AccountAPI.requestEmailChange(.init(newEmail: address, currentPassword: password))
                sentTo = address
                newEmail = ""
                password = ""
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 비밀번호 변경. 이 기기 세션만 남고 다른 기기는 로그아웃
struct ChangePasswordView: View {
    @Environment(\.dismiss) private var dismiss

    @State private var current = ""
    @State private var next = ""
    @State private var confirm = ""
    @State private var saving = false
    @State private var done = false
    @State private var errorMessage: String?

    var body: some View {
        OdoForm {
            Section {
                SecureField("현재 비밀번호", text: $current)
                    .textContentType(.password)
                SecureField("새 비밀번호", text: $next)
                    .textContentType(.newPassword)
                SecureField("새 비밀번호 확인", text: $confirm)
                    .textContentType(.newPassword)
            } footer: {
                VStack(alignment: .leading) {
                    PasswordHint(password: next)
                    if !confirm.isEmpty && confirm != next {
                        Text("두 비밀번호가 다릅니다.").foregroundStyle(Odo.destructive)
                    }
                    FormError(message: errorMessage)
                }
            }

            Section {
                Button("비밀번호 바꾸기", action: save)
                    .disabled(current.isEmpty || !PasswordHint.isValid(next) || confirm != next || saving)
                    .submitRow()
            } footer: {
                Text("바꾸면 이 기기를 뺀 다른 기기에서는\u{00A0}로그아웃됩니다.")
            }
        }
        .navigationTitle("비밀번호 변경")
        .alert("비밀번호를 바꿨습니다", isPresented: $done) {
            Button("확인") { dismiss() }
        }
    }

    private func save() {
        saving = true
        errorMessage = nil
        Task {
            defer { saving = false }
            do throws(APIError) {
                try await AccountAPI.changePassword(.init(currentPassword: current, newPassword: next))
                done = true
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 회원 탈퇴. 비밀번호로 본인 확인, 모든 차량·기록 삭제
struct WithdrawView: View {
    @Environment(AuthStore.self) private var auth

    @State private var password = ""
    @State private var confirming = false
    @State private var working = false
    @State private var errorMessage: String?

    var body: some View {
        OdoForm {
            Section {
                Text("계정과 모든 차량·정비·주유 기록이 지워지고 되돌릴 수\u{00A0}없습니다.\n남겨 두려면 먼저 내보내기를\u{00A0}하세요.")
            }
            Section {
                SecureField("비밀번호", text: $password)
                    .textContentType(.password)
            } footer: {
                FormError(message: errorMessage)
            }
            Section {
                Button("탈퇴하기", role: .destructive) { confirming = true }
                    .disabled(password.isEmpty || working)
                    .submitRow(role: .destructive)
            }
        }
        .navigationTitle("회원 탈퇴")
        // 되돌릴 수 없는 일이라 버튼 옆 말풍선이 아니라 화면 가운데 알림으로
        .alert("정말 탈퇴할까요?", isPresented: $confirming) {
            Button("탈퇴", role: .destructive, action: withdraw)
            Button("취소", role: .cancel) {}
        } message: {
            Text("계정과 모든 차량·정비·주유 기록이 지워지고 되돌릴 수\u{00A0}없습니다.\n남겨 두려면 먼저 내보내기를\u{00A0}하세요.")
        }
    }

    private func withdraw() {
        working = true
        errorMessage = nil
        Task {
            defer { working = false }
            do throws(APIError) {
                try await AccountAPI.withdraw(.init(password: password))
                // 보내지 못한 기록은 보낼 계정이 없어짐
                if let email = auth.user?.email { Outbox.shared.removeAll(owner: email) }
                auth.endLocally(notice: .withdrawn)
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 화면 모드. 이 기기에만 저장(계정 설정 아님, 웹도 브라우저에 저장)
private struct AppearanceSection: View {
    @AppStorage(ThemeChoice.storageKey) private var theme = ThemeChoice.system.rawValue

    var body: some View {
        Section {
            Picker("화면 모드", selection: $theme) {
                ForEach(ThemeChoice.allCases) { choice in
                    Text(choice.label).tag(choice.rawValue)
                }
            }
        } header: {
            Text("화면")
        } footer: {
            Text("라이트·다크 중 하나를 고르거나, 기기 설정을 그대로 따를 수\u{00A0}있습니다.")
        }
    }
}

/// 정비 예정일 알림. 이 기기에만 저장. 켤 때 권한을 묻고, 거절됐으면 설정 앱으로
/// 주 1회 정비 알림 메일(서버가 보냄). 바꾸는 즉시 저장
private struct EmailReminderSection: View {
    let user: UserResponse
    @Environment(AuthStore.self) private var auth
    @State private var saving = false
    @State private var errorMessage: String?

    var body: some View {
        Section {
            Toggle("정비·일정 알림 메일", isOn: Binding(get: { user.reminderEmail ?? false }, set: change))
                .disabled(saving)
        } footer: {
            VStack(alignment: .leading) {
                Text("정비나 일정이 지났거나 곧 할 때가 된 주에만 월요일 아침 9시쯤 한 통을\u{00A0}보냅니다.\n메일의 링크로도 끌 수\u{00A0}있습니다.")
                FormError(message: errorMessage)
            }
        }
    }

    private func change(_ on: Bool) {
        saving = true
        errorMessage = nil
        Task {
            defer { saving = false }
            do throws(APIError) {
                auth.update(try await AccountAPI.updateProfile(.init(reminderEmail: on)))
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

private struct ReminderSection: View {
    let user: UserResponse
    @AppStorage(ServiceReminders.storageKey) private var enabled = false
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.openURL) private var openURL
    @State private var denied = false

    var body: some View {
        Section {
            Toggle("정비 예정일 알림", isOn: Binding(get: { enabled }, set: change))
            if denied {
                Button("설정 열기") {
                    if let url = URL(string: UIApplication.openNotificationSettingsURLString) { openURL(url) }
                }
            }
        } header: {
            Text("알림")
        } footer: {
            VStack(alignment: .leading) {
                Text("날짜로 정한 정비의 예정일 일주일 전과 당일 오전 9시에\u{00A0}알립니다.\n주행거리로 정한 정비는 앱에서\u{00A0}확인하세요.")
                if denied {
                    Text("알림이 꺼져 있습니다.\n설정 앱에서 오도로그 알림을 허용해\u{00A0}주세요.")
                        .foregroundStyle(Odo.destructive)
                }
            }
        }
        // 설정 앱에서 돌아오면 권한 다시 확인
        .task(id: scenePhase) { await checkPermission() }
    }

    private func change(_ on: Bool) {
        Task {
            if on {
                guard await ServiceReminders.requestAuthorization() else {
                    enabled = false
                    denied = true
                    return
                }
                denied = false
            }
            enabled = on
            await ServiceReminders.refresh(for: user)
        }
    }

    private func checkPermission() async {
        let status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        // 설정 앱에서 허용하고 돌아오면 RootView 가 다시 예약
        denied = enabled && status == .denied
    }
}
