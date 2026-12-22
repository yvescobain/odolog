import SwiftUI

/// 캐릭터 꾸미기. 고르는 대로 미리 보이고, 저장해야 홈과 웹에 반영
struct CompanionView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss

    @State private var look = CompanionLook()
    @State private var saving = false
    @State private var errorMessage: String?

    private var changed: Bool { look != CompanionLook(auth.user) }

    var body: some View {
        OdoForm {
            Section {
                ZStack {
                    if look.isHidden {
                        Text("홈과 빈 화면에 캐릭터를 보이지\u{00A0}않습니다.")
                            .type(.caption)
                            .foregroundStyle(Odo.muted)
                            .multilineTextAlignment(.center)
                    } else {
                        Companion(mood: .awake, look: look, size: 112)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 168)
            } footer: {
                FormError(message: errorMessage)
            }

            Section("모양") {
                grid(CompanionLook.shapes + [CompanionLook.none], selection: $look.shape, label: CompanionLook.shapeLabel) { shape in
                    if shape == CompanionLook.none {
                        Image(systemName: "eye.slash")
                            .foregroundStyle(Odo.muted)
                    } else {
                        Companion(mood: .awake, look: look.with(shape: shape), size: 38, still: true)
                    }
                }
            }

            // 숨기면 색은 뜻이 없음. 고른 색은 다시 보일 때를 위해 그대로
            if !look.isHidden {
                Section("색") {
                    grid(CompanionLook.colors, selection: $look.color, label: CompanionLook.colorLabel) { color in
                        if color == CompanionLook.auto {
                            Image(systemName: "circle.lefthalf.filled")
                                .font(.system(size: 32, weight: .light))
                                .foregroundStyle(Odo.strong)
                        } else {
                            PaintChip(name: color)
                        }
                    }
                }
            }
        }
        .navigationTitle("캐릭터")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button("저장", action: save)
                    .disabled(!changed || saving)
            }
        }
        .onAppear { look = CompanionLook(auth.user) }
        .sensoryFeedback(.selection, trigger: look)
    }

    private func grid(
        _ options: [String], selection: Binding<String>, label: @escaping (String) -> String,
        @ViewBuilder content: @escaping (String) -> some View
    ) -> some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 52), spacing: 8)], spacing: 10) {
            ForEach(options, id: \.self) { option in
                let selected = selection.wrappedValue == option
                Button { selection.wrappedValue = option } label: {
                    content(option)
                        .frame(width: 48, height: 48)
                        // 고른 것은 바깥 고리. 색이 아니라 대비로(DESIGN 3)
                        .overlay { Circle().strokeBorder(Odo.strong, lineWidth: selected ? 2 : 0) }
                        .contentShape(.circle)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(label(option))
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .padding(.vertical, 6)
    }

    private func save() {
        saving = true
        errorMessage = nil
        Task {
            defer { saving = false }
            do throws(APIError) {
                auth.update(try await AccountAPI.updateProfile(.init(companionShape: look.shape, companionColor: look.color)))
                dismiss()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 앱에 든 공개 소프트웨어의 저작권·라이선스 원문
struct LicensesView: View {
    private var text: String {
        Bundle.main.url(forResource: "third-party-licenses", withExtension: "txt")
            .flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
    }

    var body: some View {
        ScrollView {
            Text(verbatim: text)
                .type(.caption)
                .foregroundStyle(Odo.foreground)
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(20)
        }
        .background(Odo.background)
        .navigationTitle("오픈소스 라이선스")
        .navigationBarTitleDisplayMode(.inline)
    }
}
