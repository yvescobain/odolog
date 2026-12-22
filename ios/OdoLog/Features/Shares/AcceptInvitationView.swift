import SwiftUI

/// 공유 초대 메일 링크로 열림. 어느 차인지 보이고 버튼을 눌러야 수락(메일 검사기가 미리 열어도 그대로)
/// 로그인 전이면 로그인한 뒤 링크를 다시 열라고 안내
struct AcceptInvitationView: View {
    let token: String

    @Environment(AuthStore.self) private var auth
    @Environment(AppRouter.self) private var router
    @Environment(\.dismiss) private var dismiss

    @State private var preview: InvitationPreview?
    @State private var linkInvalid = false
    @State private var working = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            OdoForm {
                if auth.user == nil {
                    Section {
                        Text("로그인한 뒤 메일의 링크를 다시\u{00A0}여세요.\n계정이 없으면 먼저 가입하세요.")
                    }
                } else if linkInvalid {
                    Section {
                        Text("공유 초대 링크가 만료되었거나 이미\u{00A0}사용되었습니다.\n차 주인에게 새 초대를 보내 달라고\u{00A0}하세요.")
                    }
                } else if let preview {
                    Section {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(preview.plateNumber)
                                .type(.caption)
                                .foregroundStyle(Odo.muted)
                            Text("\(preview.manufacturer) \(preview.modelName)")
                                .type(.section)
                                .foregroundStyle(Odo.strong)
                        }
                        Text("\(preview.ownerNickname) 님이 이 차의 기록을 함께 적자고\u{00A0}초대했습니다.")
                    } footer: {
                        VStack(alignment: .leading) {
                            Text("수락하면 정비·주유·지출·일정을 함께 읽고\u{00A0}적습니다.\n차량 정보와 삭제는 주인만\u{00A0}바꿉니다.")
                            if preview.mine {
                                Text("내 차의 초대 링크입니다.\n받을 사람에게 이 링크가 가야\u{00A0}합니다.")
                            } else if preview.alreadyMember {
                                Text("이미 함께 쓰는 차입니다.\n수락해도 바뀌는 것은\u{00A0}없습니다.")
                            }
                            FormError(message: errorMessage)
                        }
                    }

                    if !preview.mine {
                        Section {
                            Button("수락하기", action: accept)
                                .disabled(working)
                    .submitRow()
                        }
                    }
                } else {
                    Section {
                        if let errorMessage {
                            FormError(message: errorMessage)
                        } else {
                            ProgressView()
                        }
                    }
                }
            }
            .navigationTitle("차량 공유 초대")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("닫기") { dismiss() }
                }
            }
            .task(id: auth.user?.email) { await load() }
        }
    }

    private func load() async {
        guard auth.user != nil else { return }
        do throws(APIError) {
            preview = try await SharesAPI.preview(token: token)
        } catch {
            if error.code == "SHARE_LINK_INVALID" {
                linkInvalid = true
            } else if case .cancelled = error {
                return
            } else {
                errorMessage = error.displayMessage
            }
        }
    }

    private func accept() {
        working = true
        errorMessage = nil
        Task {
            defer { working = false }
            do throws(APIError) {
                let vehicle = try await SharesAPI.accept(token: token)
                dismiss()
                router.openVehicle(vehicle.id)
                if let user = auth.user { await WidgetSync.refresh(for: user) }
            } catch {
                if error.code == "SHARE_LINK_INVALID" {
                    linkInvalid = true
                } else {
                    errorMessage = error.displayMessage
                }
            }
        }
    }
}
