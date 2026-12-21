import SwiftUI
import UniformTypeIdentifiers

/// 내보내기·가져오기. 파일은 웹과 같은 JSON 이라 서로 옮길 수 있음
struct DataTransferSection: View {
    @Environment(\.formatter) private var f

    @State private var exportedFile: URL?
    @State private var exporting = false
    @State private var importing = false
    @State private var picking = false
    @State private var message: String?
    @State private var errorMessage: String?

    var body: some View {
        Section {
            if let exportedFile {
                ShareLink(item: exportedFile) {
                    Label("내보낸 파일 저장·공유", systemImage: "square.and.arrow.up")
                }
            } else {
                Button(action: export) {
                    Label(exporting ? "내보내는 중…" : "기록 내보내기", systemImage: "arrow.down.doc")
                }
                .disabled(exporting)
            }

            Button { picking = true } label: {
                Label(importing ? "가져오는 중…" : "파일에서 가져오기", systemImage: "arrow.up.doc")
            }
            .disabled(importing)
        } header: {
            Text("백업")
        } footer: {
            VStack(alignment: .leading) {
                Text("모든 차량과 기록을 JSON 파일로\u{00A0}받습니다.\n가져오기는 내 계정에 기록을 더할 뿐이고, 이미 있는 기록은\u{00A0}건너뜁니다.\n영수증 사진은 파일에 들어가지\u{00A0}않습니다.")
                if let message { Text(message) }
                FormError(message: errorMessage)
            }
        }
        .fileImporter(isPresented: $picking, allowedContentTypes: [.json]) { result in
            if case let .success(url) = result {
                restore(from: url)
            }
        }
    }

    private func export() {
        exporting = true
        errorMessage = nil
        Task {
            defer { exporting = false }
            do throws(APIError) {
                let data = try await AccountAPI.export()
                let url = FileManager.default.temporaryDirectory
                    .appending(path: "odolog-\(f.todayString).json")
                do {
                    try data.write(to: url, options: .atomic)
                    exportedFile = url
                } catch {
                    errorMessage = String(localized: "파일을 만들지 못했습니다.", bundle: .app)
                }
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }

    private func restore(from url: URL) {
        message = nil
        errorMessage = nil

        // 파일 앱에서 고른 파일은 보안 범위 안에서만 읽힘
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }

        // 모양 확인만 해석해서 하고, 보낼 때는 원래 바이트(숫자를 다시 쓰지 않게)
        guard let data = try? Data(contentsOf: url),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              object["vehicles"] is [Any],
              let vehicles = JSONSlice.topLevelValue("vehicles", in: data)
        else {
            errorMessage = String(localized: "오도로그에서 내보낸 파일이\u{00A0}아닙니다.", bundle: .app)
            return
        }
        // 만든 정비 종류도 함께. 빠지면 그 종류의 기록이 이름 없는 기타로 들어감. 옛 파일에는 없음
        var payload = Data("{\"vehicles\":".utf8) + vehicles
        if object["customServiceTypes"] is [Any],
           let types = JSONSlice.topLevelValue("customServiceTypes", in: data) {
            payload += Data(",\"customServiceTypes\":".utf8) + types
        }
        payload += Data("}".utf8)
        guard payload.count <= APIClient.maxBodyBytes else {
            errorMessage = String(localized: "파일이 너무 큽니다.\n10MB까지 가져올 수\u{00A0}있습니다.", bundle: .app)
            return
        }

        importing = true
        Task {
            defer { importing = false }
            do throws(APIError) {
                let r = try await AccountAPI.restore(payload)
                message = String(localized: "차량 \(f.count(r.addedVehicles))대, 정비 \(f.count(r.addedMaintenanceRecords))건, 주유 \(f.count(r.addedFuelRecords))건, 지출 \(f.count(r.addedExpenses))건, 일정 \(f.count(r.addedRenewals ?? 0))건을\u{00A0}더했습니다.\n이미 있던 기록 \(f.count(r.skippedRecords))건은\u{00A0}건너뛰었습니다.", bundle: .app)
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}
