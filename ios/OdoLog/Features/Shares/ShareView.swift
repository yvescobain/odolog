import SwiftUI

/// 주인만 여는 공유 화면. 주소로 초대하고, 함께 쓰는 사람과 보낸 초대를 밀어서 거둠
/// 받는 주소가 가입돼 있는지는 서버도 말하지 않음. 보냈다는 사실만 알림
struct ShareView: View {
    let vehicleId: String

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss

    @State private var shares: VehicleShareResponse?
    @State private var email = ""
    @State private var sentTo: String?
    @State private var sending = false
    @State private var errorMessage: String?
    @State private var pendingMember: VehicleShareResponse.Member?

    private var full: Bool {
        guard let shares else { return false }
        return shares.members.count + shares.invitations.count >= shares.limit
    }

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    Text("가족이나 함께 타는 사람을 초대하면 기록을 같이 읽고\u{00A0}적습니다.\n차량 정보·주기·삭제는 나만\u{00A0}바꿉니다.")
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                }

                if let shares, !shares.members.isEmpty {
                    Section("함께 쓰는 사람") {
                        ForEach(shares.members) { member in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(member.nickname)
                                Text(member.email)
                                    .type(.caption)
                                    .foregroundStyle(Odo.muted)
                            }
                            .swipeActions {
                                Button("내보내기", role: .destructive) { pendingMember = member }
                                    .tint(Odo.destructiveFill)
                            }
                        }
                    }
                }

                if let shares, !shares.invitations.isEmpty {
                    Section("수락 기다림") {
                        ForEach(shares.invitations) { invitation in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(invitation.email)
                                Text("\(f.date(String(invitation.expiresAt.prefix(10))))까지")
                                    .type(.caption)
                                    .foregroundStyle(Odo.muted)
                            }
                            .swipeActions {
                                Button("초대 취소", role: .destructive) { cancel(invitation) }
                                    .tint(Odo.destructiveFill)
                            }
                        }
                    }
                }

                if let sentTo {
                    Section {
                        Label("\(sentTo) 주소로 초대 링크를\u{00A0}보냈습니다.\n7일 안에 열어야\u{00A0}합니다.", systemImage: "envelope.badge")
                    }
                }

                if full, let shares {
                    Section {
                        Text("차 한 대는 \(shares.limit)명까지 함께\u{00A0}씁니다.\n더 초대하려면 한 명을\u{00A0}내보내세요.")
                            .type(.caption)
                            .foregroundStyle(Odo.muted)
                    } footer: {
                        FormError(message: errorMessage)
                    }
                } else {
                    Section {
                        TextField("초대할 이메일", text: $email)
                            .keyboardType(.emailAddress)
                            .textContentType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    } footer: {
                        VStack(alignment: .leading) {
                            Text("가입하지 않은 주소여도\u{00A0}됩니다.\n링크를 연 뒤 가입하면\u{00A0}됩니다.")
                            FormError(message: errorMessage)
                        }
                    }

                    Section {
                        Button("초대 보내기", action: invite)
                            .disabled(email.trimmed.isEmpty || sending)
                    .submitRow()
                    }
                }
            }
            .navigationTitle("함께 쓰기")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("닫기") { dismiss() }
                }
            }
            .task { await reload() }
            .refreshable { await reload() }
            .confirmationDialog("이 사람을 내보낼까요?", isPresented: Binding(presenting: $pendingMember), titleVisibility: .visible, presenting: pendingMember) { member in
                Button("내보내기", role: .destructive) { remove(member) }
                Button("취소", role: .cancel) { pendingMember = nil }
            } message: { _ in
                Text("그동안 적은 기록은 차에\u{00A0}남습니다.")
            }
        }
    }

    private func reload() async {
        do throws(APIError) {
            shares = try await SharesAPI.get(vehicleId)
        } catch {
            if case .cancelled = error { return }
            errorMessage = error.displayMessage
        }
    }

    private func invite() {
        let address = email.trimmed
        sending = true
        errorMessage = nil
        sentTo = nil
        Task {
            defer { sending = false }
            do throws(APIError) {
                try await SharesAPI.invite(vehicleId, email: address)
                sentTo = address
                email = ""
                await reload()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }

    private func cancel(_ invitation: VehicleShareResponse.Invitation) {
        errorMessage = nil
        Task {
            do throws(APIError) {
                try await SharesAPI.cancelInvitation(vehicleId, invitation.id)
            } catch {
                errorMessage = error.displayMessage
            }
            await reload()
        }
    }

    private func remove(_ member: VehicleShareResponse.Member) {
        pendingMember = nil
        errorMessage = nil
        Task {
            do throws(APIError) {
                try await SharesAPI.removeMember(vehicleId, member.id)
            } catch {
                errorMessage = error.displayMessage
            }
            await reload()
        }
    }
}
