import Foundation

/// 차 한 대의 한 해. 백엔드 AnnualReportResponse 대응, 계산은 서버
nonisolated struct AnnualReport: Decodable {
    nonisolated struct Vehicle: Decodable {
        let plateNumber: String
        let manufacturer: String
        let modelName: String
        let powertrain: String
    }

    nonisolated struct Distance: Decodable {
        let km: Int
        /// 전년도 날짜일 수 있음
        let from: String
        let to: String
        /// 1km 에 든 최소 단위 금액. 낼 수 없으면 nil
        let costPerKm: Double?
    }

    nonisolated struct ServiceLine: Decodable, Identifiable {
        let id: String
        let date: String
        let type: String
        let customTypeName: String?
        let odometer: Int?
        /// 모르면 nil. 0 은 무료
        let cost: Int?
        let currency: String
    }

    let vehicle: Vehicle
    let year: Int
    /// 고를 수 있는 해. 최근 순
    let years: [Int]
    /// 다음 정비를 판정한 날. 지난 해의 리포트도 오늘
    let today: String
    let currency: String
    let recordCount: Int
    /// 통화가 달라 합계에서 뺀 건수
    let otherCurrencyCount: Int
    let totalCost: Int
    let fuelCost: Int
    let maintenanceCost: Int
    let expenseCost: Int
    let monthly: [HomeSummary.MonthlyCost]
    /// 잴 수 없으면 nil
    let distance: Distance?
    /// 날짜 오름차순
    let services: [ServiceLine]
    let nextServices: [NextServiceResponse]
}

enum ReportsAPI {
    static func annual(_ vehicleId: String, year: Int) async throws(APIError) -> AnnualReport {
        try await APIClient.shared.get("/api/vehicles/\(vehicleId)/reports/annual?year=\(year)")
    }
}
