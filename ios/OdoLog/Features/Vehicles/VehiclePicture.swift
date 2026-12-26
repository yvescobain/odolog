import PhotosUI
import SwiftUI
import UIKit

/// 차량 상세 맨 위. 올린 사진이 있으면 사진, 없으면 차 그림. 웹 VehiclePicture 대응
/// 고르면 바로 올리고 지우면 바로 지움. 올리기·지우기는 주인만
struct VehiclePicture: View {
    let vehicle: VehicleResponse
    let onUpdated: (VehicleResponse) -> Void

    /// 받아 둔 사진. 번호가 지금 사진과 같을 때만 보여 줌
    @State private var loaded: (id: String, image: UIImage)?
    @State private var loadFailed = false
    @State private var picked: PhotosPickerItem?
    @State private var working = false
    @State private var confirmRemove = false
    @State private var errorMessage: String?

    var body: some View {
        VStack(spacing: 12) {
            if let photoId = vehicle.photoId, !loadFailed {
                photo(photoId)
            } else if let bodyType = vehicle.shownBodyType {
                // 종류를 모르는 차는 그림 없이. 차량 정보에서 고르면 나타남
                CarStage(bodyType: bodyType, color: vehicle.paint)
            }

            if loadFailed {
                ErrorBox(message: String(localized: "사진을 불러오지 못했습니다.", bundle: .app))
            }
            if let errorMessage {
                ErrorBox(message: errorMessage)
            }
            if !vehicle.isShared {
                controls
            }
        }
        .frame(maxWidth: .infinity)
        .task(id: vehicle.photoId) { await load() }
        .onChange(of: picked) { _, item in
            guard let item else { return }
            picked = nil
            Task { await upload(item) }
        }
        .confirmationDialog("이 사진을 지울까요?", isPresented: $confirmRemove, titleVisibility: .visible) {
            Button("삭제", role: .destructive) { Task { await remove() } }
            Button("취소", role: .cancel) {}
        }
    }

    /// 받는 동안도 사진과 같은 자리. 아래 내용이 밀리지 않게
    private func photo(_ photoId: String) -> some View {
        Odo.wash
            .aspectRatio(3 / 2, contentMode: .fit)
            .overlay {
                if let loaded, loaded.id == photoId {
                    Image(uiImage: loaded.image).resizable().scaledToFill()
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
            .frame(maxWidth: 512)
            .accessibilityElement()
            .accessibilityAddTraits(.isImage)
            .accessibilityLabel(Text("\(vehicle.displayName) 사진"))
            .accessibilityIdentifier("vehicle-photo")
    }

    private var controls: some View {
        VStack(spacing: 4) {
            HStack(spacing: 4) {
                // 라벨 클로저는 Sendable 이라 상태를 미리 읽어 넘김
                let title = working
                    ? String(localized: "처리 중…", bundle: .app)
                    : vehicle.photoId == nil
                        ? String(localized: "내 차 사진 넣기", bundle: .app)
                        : String(localized: "사진 바꾸기", bundle: .app)
                PhotosPicker(selection: $picked, matching: .images) {
                    Label(title, systemImage: "photo.badge.plus")
                }
                .buttonStyle(.ghost(.small))
                if vehicle.photoId != nil {
                    Button("사진 지우기") { confirmRemove = true }
                        .buttonStyle(.ghost(.small))
                }
            }
            .disabled(working)
            // 올리기 전에만. 번호판이 보이는 사진이 흔함
            if vehicle.photoId == nil {
                Text("나와 이 차를 함께 쓰는 사람에게만\u{00A0}보입니다.\n번호판이 찍힌 사진은 그대로\u{00A0}보입니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .multilineTextAlignment(.center)
            }
        }
    }

    private func load() async {
        loadFailed = false
        // 한 번 올린 사진은 바뀌지 않아 받은 것은 다시 받지 않음
        guard let photoId = vehicle.photoId, loaded?.id != photoId else { return }
        do throws(APIError) {
            let data = try await PhotosAPI.vehiclePhoto(vehicle.id, photoId)
            guard let image = UIImage(data: data) else {
                loadFailed = true
                return
            }
            loaded = (photoId, image)
        } catch .cancelled {
            return
        } catch {
            loadFailed = true
        }
    }

    private func upload(_ item: PhotosPickerItem) async {
        errorMessage = nil
        working = true
        defer { working = false }
        let maxBytes = Limits.maxPhotoBytes
        // HEIC 도 UIImage 가 읽음. 서버는 JPEG 만 받아 다시 그려 보냄. 위치 정보도 여기서 빠짐
        guard let original = try? await item.loadTransferable(type: Data.self),
              let jpeg = await Task.detached(operation: { PhotoEncoder.jpeg(from: original, maxBytes: maxBytes) }).value
        else {
            errorMessage = String(localized: "이 사진을 읽지 못했습니다.", bundle: .app)
            return
        }
        do throws(APIError) {
            let updated = try await PhotosAPI.uploadVehiclePhoto(vehicle.id, jpeg: jpeg)
            // 방금 보낸 것이라 다시 받지 않음
            if let photoId = updated.photoId, let image = UIImage(data: jpeg) { loaded = (photoId, image) }
            onUpdated(updated)
        } catch {
            errorMessage = error.displayMessage
        }
    }

    private func remove() async {
        errorMessage = nil
        working = true
        defer { working = false }
        do throws(APIError) {
            onUpdated(try await PhotosAPI.deleteVehiclePhoto(vehicle.id))
        } catch {
            errorMessage = error.displayMessage
        }
    }
}
