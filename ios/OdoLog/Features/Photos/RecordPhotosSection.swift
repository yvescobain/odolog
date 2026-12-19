import PhotosUI
import SwiftUI
import UIKit

/// 기록 하나의 영수증 사진(폼 안의 구역). 고르면 바로 올리고 지우면 바로 지움 — 기록 저장과 따로. 웹 RecordPhotos 대응
struct RecordPhotosSection: View {
    let vehicleId: String
    let target: PhotoTarget
    let recordId: String

    @State private var photos: [RecordPhoto] = []
    @State private var images: [String: UIImage] = [:]
    @State private var loaded = false
    @State private var picked: [PhotosPickerItem] = []
    @State private var adding = false
    @State private var removing: RecordPhoto?
    @State private var viewing: RecordPhoto?
    @State private var errorMessage: String?

    private var room: Int { Limits.maxPhotosPerRecord - photos.count }

    var body: some View {
        Section {
            if !photos.isEmpty {
                HStack(spacing: 14) {
                    ForEach(Array(photos.enumerated()), id: \.element.id) { index, photo in
                        thumbnail(photo, index: index + 1)
                    }
                }
                .padding(.vertical, 6)
            }
            if loaded && room > 0 {
                // 라벨 클로저는 Sendable 이라 상태를 미리 읽어 넘김
                let title = adding ? String(localized: "올리는 중…", bundle: .app) : String(localized: "사진 붙이기", bundle: .app)
                PhotosPicker(selection: $picked, maxSelectionCount: room, matching: .images) {
                    Label(title, systemImage: "photo.badge.plus")
                }
                .disabled(adding)
            }
            if let errorMessage {
                FormError(message: errorMessage)
            }
        } header: {
            Text("영수증 사진")
        } footer: {
            Text("기록 하나에 3장까지.\n내보내기 파일에는 들어가지\u{00A0}않습니다.")
        }
        .task { await reload() }
        .onChange(of: picked) { _, items in
            guard !items.isEmpty else { return }
            picked = []
            Task { await upload(items) }
        }
        .confirmationDialog("이 사진을 지울까요?", isPresented: Binding(presenting: $removing), titleVisibility: .visible, presenting: removing) { photo in
            Button("삭제", role: .destructive) { Task { await remove(photo) } }
            Button("취소", role: .cancel) { removing = nil }
        }
        .sheet(item: $viewing) { photo in
            PhotoViewer(image: images[photo.id])
        }
    }

    private func thumbnail(_ photo: RecordPhoto, index: Int) -> some View {
        // 목록 행 안의 버튼은 plain 이어야 행 전체가 한 버튼으로 눌리지 않음
        Button { viewing = photo } label: {
            Group {
                if let image = images[photo.id] {
                    Image(uiImage: image).resizable().scaledToFill()
                } else {
                    Odo.wash
                }
            }
            .frame(width: 72, height: 72)
            .clipShape(RoundedRectangle(cornerRadius: Radius.field, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Radius.field, style: .continuous).stroke(Odo.border))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("사진 \(index) 크게 보기"))
        .overlay(alignment: .topTrailing) {
            Button { removing = photo } label: {
                Image(systemName: "xmark")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(Odo.strong)
                    .frame(width: 24, height: 24)
                    .glassEffect(.regular.interactive(), in: Circle())
            }
            .buttonStyle(.plain)
            .offset(x: 8, y: -8)
            .accessibilityLabel(Text("사진 지우기 \(index)"))
        }
    }

    private func reload() async {
        do throws(APIError) {
            photos = try await PhotosAPI.list(vehicleId).filter { $0.recordId == recordId }
            loaded = true
        } catch {
            if case .cancelled = error { return }
            errorMessage = String(localized: "사진을 불러오지 못했습니다.", bundle: .app)
            return
        }
        // 한 번 올린 사진은 바뀌지 않아 받은 것은 다시 받지 않음
        for photo in photos where images[photo.id] == nil {
            if let data = try? await PhotosAPI.content(vehicleId, photo.id), let image = UIImage(data: data) {
                images[photo.id] = image
            }
        }
    }

    private func upload(_ items: [PhotosPickerItem]) async {
        errorMessage = nil
        adding = true
        defer { adding = false }
        let maxBytes = Limits.maxPhotoBytes
        for item in items.prefix(room) {
            // HEIC 도 UIImage 가 읽음. 서버는 JPEG 만 받아 다시 그려 보냄
            guard let original = try? await item.loadTransferable(type: Data.self),
                  let jpeg = await Task.detached(operation: { PhotoEncoder.jpeg(from: original, maxBytes: maxBytes) }).value
            else {
                errorMessage = String(localized: "이 사진을 읽지 못했습니다.", bundle: .app)
                break
            }
            do throws(APIError) {
                _ = try await PhotosAPI.upload(vehicleId, target, recordId, jpeg: jpeg)
            } catch {
                errorMessage = error.displayMessage
                break
            }
        }
        await reload()
    }

    private func remove(_ photo: RecordPhoto) async {
        removing = nil
        errorMessage = nil
        do throws(APIError) {
            try await PhotosAPI.delete(vehicleId, photo.id)
        } catch {
            errorMessage = error.displayMessage
        }
        await reload()
    }
}

/// 사진을 JPEG 로 다시 그림. 긴 변 2000px, 화질을 먼저 낮추고 그래도 크면 크기를 줄임
/// 다시 그리면 위치 정보(EXIF)도 빠짐. 방향은 UIImage.draw 가 바로잡음
nonisolated enum PhotoEncoder {
    static func jpeg(from data: Data, maxBytes: Int) -> Data? {
        guard let image = UIImage(data: data), image.size.width > 0, image.size.height > 0 else { return nil }
        let fit = min(1, 2000 / max(image.size.width, image.size.height))
        for scale in [1.0, 0.7, 0.5] {
            let size = CGSize(width: max(1, (image.size.width * fit * scale).rounded()),
                              height: max(1, (image.size.height * fit * scale).rounded()))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            format.opaque = true
            // 투명한 PNG 가 검게 나오지 않게 흰 바탕
            let redrawn = UIGraphicsImageRenderer(size: size, format: format).image { context in
                UIColor.white.setFill()
                context.fill(CGRect(origin: .zero, size: size))
                image.draw(in: CGRect(origin: .zero, size: size))
            }
            for quality in [0.85, 0.7, 0.55] {
                if let jpeg = redrawn.jpegData(compressionQuality: quality), jpeg.count <= maxBytes {
                    return jpeg
                }
            }
        }
        return nil
    }
}

/// 사진 크게 보기
private struct PhotoViewer: View {
    let image: UIImage?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Group {
                if let image {
                    Image(uiImage: image)
                        .resizable()
                        .scaledToFit()
                        .accessibilityLabel(Text("영수증 사진"))
                } else {
                    ProgressView()
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Odo.background)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("닫기") { dismiss() }
                }
            }
        }
    }
}

/// 목록 행의 사진 표시. 없으면 그리지 않음
struct PhotoBadge: View {
    let count: Int

    var body: some View {
        if count > 0 {
            HStack(spacing: 3) {
                Image(systemName: "camera")
                Text(verbatim: "\(count)")
            }
            .type(.caption)
            .foregroundStyle(Odo.muted)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text("사진 \(count)장"))
        }
    }
}
