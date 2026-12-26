import Foundation

/// 사진이 붙는 기록 종류. 각 기록 API 의 경로 조각과 같음
enum PhotoTarget: String {
    case maintenance = "maintenance-records"
    case fuel = "fuel-records"
    case expense = "expenses"
}

/// 사진 한 장의 공개 id 와 붙은 기록의 공개 id. 내용은 따로 받음
nonisolated struct RecordPhoto: Decodable, Identifiable, Hashable {
    let id: String
    let recordId: String
}

enum PhotosAPI {
    /// 한 차량의 사진 목록. 기록 세 종류를 한 번에
    static func list(_ vehicleId: String) async throws(APIError) -> [RecordPhoto] {
        try await APIClient.shared.get("/api/vehicles/\(vehicleId)/photos")
    }

    static func content(_ vehicleId: String, _ photoId: String) async throws(APIError) -> Data {
        try await APIClient.shared.getImage("/api/vehicles/\(vehicleId)/photos/\(photoId)")
    }

    static func upload(_ vehicleId: String, _ target: PhotoTarget, _ recordId: String, jpeg: Data) async throws(APIError) -> RecordPhoto {
        try await APIClient.shared.post("/api/vehicles/\(vehicleId)/\(target.rawValue)/\(recordId)/photos", jpeg: jpeg)
    }

    static func delete(_ vehicleId: String, _ photoId: String) async throws(APIError) {
        try await APIClient.shared.send("DELETE", "/api/vehicles/\(vehicleId)/photos/\(photoId)")
    }

    // 내 차 사진. 한 장이라 올리면 바뀜, 답은 고친 차량

    static func uploadVehiclePhoto(_ vehicleId: String, jpeg: Data) async throws(APIError) -> VehicleResponse {
        try await APIClient.shared.post("/api/vehicles/\(vehicleId)/vehicle-photo", jpeg: jpeg)
    }

    static func deleteVehiclePhoto(_ vehicleId: String) async throws(APIError) -> VehicleResponse {
        try await APIClient.shared.delete("/api/vehicles/\(vehicleId)/vehicle-photo")
    }

    static func vehiclePhoto(_ vehicleId: String, _ photoId: String) async throws(APIError) -> Data {
        try await APIClient.shared.getImage("/api/vehicles/\(vehicleId)/vehicle-photo/\(photoId)")
    }

    /// 기록 id → 사진 수. 목록 행의 표시용이라 실패하면 표시만 빠짐
    static func counts(_ vehicleId: String) async -> [String: Int] {
        guard let photos = try? await list(vehicleId) else { return [:] }
        return photos.reduce(into: [:]) { counts, photo in counts[photo.recordId, default: 0] += 1 }
    }
}
