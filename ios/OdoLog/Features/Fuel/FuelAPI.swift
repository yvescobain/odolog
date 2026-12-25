import Foundation

nonisolated struct FuelRecordResponse: Decodable, Identifiable, Hashable {
    let id: String
    /// FUEL · ELECTRIC. 옛 서버면 없음(주유)
    let energy: String?
    /// GASOLINE · PREMIUM_GASOLINE · DIESEL · LPG. 모르거나 충전·옛 서버면 없음
    let fuelType: String?
    let fueledAt: String
    let odometer: Int
    let liters: Double?
    /// 충전량(kWh). 충전만
    let kwh: Double?
    /// 통화의 최소 단위. 안 적었으면 null
    let totalCost: Int?
    let currency: String
    let memo: String?
    /// 연비 기준점 여부
    let resetPoint: Bool
    let fullTank: Bool
    /// CLOSING · PREVIOUS · NEXT · NONE (서버 계산)
    let litersUse: String
    let pricePerLiter: Int?
    let distance: Int?
    let efficiency: Double?
    /// START_NOT_FULL · LITERS_UNKNOWN
    let efficiencyGap: String?
    let efficiencySuspicious: Bool
    let missingRecordSuspected: Bool
    let dateBeforePrevious: Bool

    var isCharge: Bool { energy == "ELECTRIC" }
    /// 에너지에 맞는 양(주유 L, 충전 kWh)
    var amount: Double? { isCharge ? kwh : liters }
}

nonisolated struct FuelTrendPoint: Decodable, Hashable {
    let fueledAt: String
    let efficiency: Double
}

nonisolated struct FuelSummaryResponse: Decodable {
    let recordCount: Int
    let totalCost: Int?
    let currency: String
    let otherCurrencyRecordCount: Int
    let totalLiters: Double?
    let totalDistance: Int?
    let averageEfficiency: Double?
    let latestRecordId: String?
    let resetPointId: String?
    let longSegmentCount: Int
    let excludedSegmentCount: Int
    let trend: [FuelTrendPoint]
    /// 충전만의 같은 계산. 위의 건수·비용·주행은 합계, 주유량·연비·기준점은 주유만
    let electric: ElectricSummary?
}

nonisolated struct ElectricSummary: Decodable {
    let recordCount: Int
    let totalKwh: Double?
    let averageEfficiency: Double?
    let latestRecordId: String?
    let resetPointId: String?
    let longSegmentCount: Int
    let excludedSegmentCount: Int
    let trend: [FuelTrendPoint]
}

nonisolated struct FuelRecordRegisterRequest: Codable {
    let fueledAt: String
    let odometer: Int
    /// FUEL · ELECTRIC
    let energy: String
    let liters: Double?
    let kwh: Double?
    let totalCost: Int?
    let memo: String?
    let fullTank: Bool
    /// 모르거나 충전이면 nil. 이 칸이 생기기 전에 기기에 남은 기록도 nil
    let fuelType: String?
}

/// 부분 수정. 비움은 clear 플래그로
nonisolated struct FuelRecordUpdateRequest: Encodable {
    var fueledAt: String?
    var odometer: Int?
    var liters: Double?
    var kwh: Double?
    var totalCost: Int?
    var clearLiters: Bool?
    var clearKwh: Bool?
    var clearTotalCost: Bool?
    var memo: String?
    var resetPoint: Bool?
    var fullTank: Bool?
    var fuelType: String?
    var clearFuelType: Bool?
}

enum FuelAPI {
    private static func base(_ vehicleId: String) -> String {
        "/api/vehicles/\(vehicleId)/fuel-records"
    }

    /// sort 미전송. 서버 고정(연비 계산의 전제)
    static func list(_ vehicleId: String, page: Int, size: Int = 20) async throws(APIError) -> Page<FuelRecordResponse> {
        try await APIClient.shared.get("\(base(vehicleId))?page=\(page)&size=\(size)")
    }

    static func summary(_ vehicleId: String) async throws(APIError) -> FuelSummaryResponse {
        try await APIClient.shared.get("\(base(vehicleId))/summary")
    }

    static func register(_ vehicleId: String, _ request: FuelRecordRegisterRequest, saveKey: String) async throws(APIError) -> FuelRecordResponse {
        try await APIClient.shared.post(base(vehicleId), body: request, saveKey: saveKey)
    }

    static func update(_ vehicleId: String, _ recordId: String, _ request: FuelRecordUpdateRequest) async throws(APIError) -> FuelRecordResponse {
        try await APIClient.shared.patch("\(base(vehicleId))/\(recordId)", body: request)
    }

    static func delete(_ vehicleId: String, _ recordId: String) async throws(APIError) {
        try await APIClient.shared.send("DELETE", "\(base(vehicleId))/\(recordId)")
    }
}
