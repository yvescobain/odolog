import SwiftUI

/// 수정 폼 맨 아래의 삭제. 묻고 나서 지우고, 실패하면 폼을 그대로 둔 채 이유를 보임
struct DeleteSection: View {
    let question: LocalizedStringKey
    var message: LocalizedStringKey?
    /// 저장 중에는 누를 수 없음
    @Binding var busy: Bool
    let delete: () async throws(APIError) -> Void
    let onDeleted: () -> Void

    @State private var confirming = false
    @State private var errorMessage: String?

    var body: some View {
        Section {
            Button(role: .destructive) { confirming = true } label: {
                Label("삭제", systemImage: "trash")
                    .foregroundStyle(Odo.destructive)
                    .frame(maxWidth: .infinity)
            }
            .disabled(busy)
            .confirmationDialog(question, isPresented: $confirming, titleVisibility: .visible) {
                Button("삭제", role: .destructive, action: run)
                Button("취소", role: .cancel) {}
            } message: {
                if let message { Text(message) }
            }
            if let errorMessage {
                FormError(message: errorMessage)
            }
        }
    }

    private func run() {
        guard !busy else { return }
        busy = true
        errorMessage = nil
        Task {
            defer { busy = false }
            do throws(APIError) {
                try await delete()
                onDeleted()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}
