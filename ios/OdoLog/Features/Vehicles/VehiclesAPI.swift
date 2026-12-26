import SwiftUI

/// 백엔드 vehicle DTO 대응
nonisolated struct VehicleResponse: Codable, Identifiable, Hashable {
    /// 공개 id(12자)
    let id: String
    let plateNumber: String
    let manufacturer: String
    let modelName: String
    /// 예전 데이터는 null 가능
    let modelYear: Int?
    let odometer: Int
    /// 차체 색 이름(WHITE…). 모르면 null. 모르는 값도 문자열 그대로
    let color: String?
    /// COMBUSTION · ELECTRIC · PLUG_IN_HYBRID. 옛 서버면 없음(연료)
    let powertrain: String?
    /// 목록 조회에서만 채움
    let overdueServiceCount: Int?
    let dueSoonServiceCount: Int?
    /// OWNER · MEMBER(공유받음). 옛 서버면 없음(내 차)
    var role: String? = nil
    /// 공유받은 차의 주인 닉네임. 내 차면 nil
    var ownerNickname: String? = nil
    /// 새 기록 금액의 통화(주인 설정). 옛 서버면 없음
    var currency: String? = nil
    /// 새 주유 기록의 기본 유종. 모르거나 전기차·옛 서버면 없음
    var fuelType: String? = nil
    /// 직접 고른 차 종류. 안 골랐거나 옛 서버면 없음(모델명으로 짐작)
    var bodyType: String? = nil
    /// 색상판에서 직접 고른 색(#RRGGBB). 있으면 color 는 nil. 옛 서버면 없음
    var customColor: String? = nil
    /// 내 차 사진의 공개 id. 없거나 옛 서버면 nil(3D 그림)
    var photoId: String? = nil

    /// 두 색 칸을 하나로. 이름 또는 #RRGGBB
    var paint: String? { customColor ?? color }
    var displayName: String { "\(manufacturer) \(modelName)" }
    /// 공유받은 차. 차량 정보·주기·삭제·공유는 주인만
    var isShared: Bool { role == "MEMBER" }
}

extension VehicleResponse {
    /// 그림으로 보여 줄 종류. 직접 고른 값이 먼저, 없으면 이름으로. 모르면 nil(그림 없음)
    var shownBodyType: String? { BodyType.shown(bodyType, modelName: modelName, manufacturer: manufacturer) }
}

/// 차 종류. 차 그림의 모양(웹 BODY_TYPES)
enum BodyType {
    static func known(_ name: String?) -> String? {
        name.flatMap { BodyTypeGuess.all.contains($0) ? $0 : nil }
    }

    static func shown(_ chosen: String?, modelName: String, manufacturer: String) -> String? {
        known(chosen) ?? BodyTypeGuess.shared(modelName, manufacturer: manufacturer)
    }

    static func label(_ name: String) -> String {
        switch name {
        case "COMPACT": return String(localized: "경차", bundle: .app)
        case "HATCHBACK": return String(localized: "해치백", bundle: .app)
        case "SEDAN": return String(localized: "세단", bundle: .app)
        case "COUPE": return String(localized: "쿠페", bundle: .app)
        case "SUV": return "SUV"
        case "VAN": return String(localized: "승합차", bundle: .app)
        case "PICKUP": return String(localized: "픽업", bundle: .app)
        case "TRUCK": return String(localized: "트럭", bundle: .app)
        default: return name
        }
    }

    /// 자동으로 뒀을 때의 이름. 짐작한 종류를 괄호로
    static func autoLabel(_ guess: String?) -> String {
        guess.map { String(localized: "자동 (\(label($0)))", bundle: .app) } ?? String(localized: "자동", bundle: .app)
    }
}

/// 동력에 따라 달라지는 것. 모르는 값은 연료처럼
extension VehicleResponse {
    var isElectric: Bool { powertrain == "ELECTRIC" }
    var isPlugIn: Bool { powertrain == "PLUG_IN_HYBRID" }
    /// 주유 기록을 받는지(전기차가 아니면)
    var takesFuel: Bool { !isElectric }
    /// 충전 기록을 받는지
    var takesCharge: Bool { isElectric || isPlugIn }
}

/// 동력 고르기 목록. 일반 하이브리드는 연료
enum Powertrain {
    static let all = ["COMBUSTION", "ELECTRIC", "PLUG_IN_HYBRID"]

    static func label(_ name: String) -> String {
        switch name {
        case "ELECTRIC": return String(localized: "전기", bundle: .app)
        case "PLUG_IN_HYBRID": return String(localized: "플러그인 하이브리드", bundle: .app)
        default: return String(localized: "연료", bundle: .app)
        }
    }
}

/// 유종 고르기. 차량에는 새 기록의 기본값, 기록에는 그때 넣은 것
enum FuelType {
    static let all = ["GASOLINE", "PREMIUM_GASOLINE", "DIESEL", "LPG"]

    /// 모르는 값은 그대로 보임
    static func label(_ name: String) -> String {
        switch name {
        case "GASOLINE": return String(localized: "휘발유", bundle: .app)
        case "PREMIUM_GASOLINE": return String(localized: "고급 휘발유", bundle: .app)
        case "DIESEL": return String(localized: "경유", bundle: .app)
        default: return name
        }
    }
}

/// 유종 피커. nil 은 모름
struct FuelTypePicker: View {
    @Binding var selection: String?

    var body: some View {
        Picker("유종", selection: $selection) {
            Text("모름").tag(String?.none)
            ForEach(FuelType.all, id: \.self) { name in
                Text(verbatim: FuelType.label(name)).tag(String?.some(name))
            }
        }
    }
}

nonisolated struct VehicleRegisterRequest: Encodable {
    let plateNumber: String
    let manufacturer: String
    let modelName: String
    let modelYear: Int
    /// 지금 계기판 값(km)
    let odometer: Int
    let color: String?
    /// 직접 고른 색. color 와 둘 중 하나만
    let customColor: String?
    let powertrain: String
    let fuelType: String?
    let bodyType: String?
}

/// 부분 수정. 보낸 칸만
nonisolated struct VehicleUpdateRequest: Encodable {
    var plateNumber: String?
    var manufacturer: String?
    var modelName: String?
    var modelYear: Int?
    var color: String?
    /// 직접 고른 색. 보내면 서버가 color 를 비움. 반대도 같음
    var customColor: String?
    /// 색 지우기(둘 다). nil 과 "안 보냄" 을 가르려고 따로
    var clearColor: Bool?
    /// 바꿔도 이미 적은 기록은 그대로
    var powertrain: String?
    var fuelType: String?
    var clearFuelType: Bool?
    var bodyType: String?
    var clearBodyType: Bool?
}

nonisolated struct UpdateOdometerRequest: Encodable {
    let odometer: Int
    /// 감소 허용. 자릿수 오타 정정 때만
    let force: Bool?
}

enum VehiclesAPI {
    static func list(page: Int, size: Int = 20) async throws(APIError) -> Page<VehicleResponse> {
        try await APIClient.shared.get("/api/vehicles?page=\(page)&size=\(size)")
    }

    static func fetch(_ id: String) async throws(APIError) -> VehicleResponse {
        try await APIClient.shared.get("/api/vehicles/\(id)")
    }

    static func register(_ request: VehicleRegisterRequest) async throws(APIError) -> VehicleResponse {
        try await APIClient.shared.post("/api/vehicles", body: request)
    }

    static func update(_ id: String, _ request: VehicleUpdateRequest) async throws(APIError) -> VehicleResponse {
        try await APIClient.shared.patch("/api/vehicles/\(id)", body: request)
    }

    static func updateOdometer(_ id: String, _ request: UpdateOdometerRequest) async throws(APIError) -> VehicleResponse {
        try await APIClient.shared.patch("/api/vehicles/\(id)/odometer", body: request)
    }

    static func delete(_ id: String) async throws(APIError) {
        try await APIClient.shared.send("DELETE", "/api/vehicles/\(id)")
    }
}
