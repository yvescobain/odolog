import Foundation

/// 홈 요약. 백엔드 summary DTO 대응, 계산은 서버
nonisolated struct HomeSummary: Decodable {
    let vehicleCount: Int
    let totalOdometer: Int
    let recordCount: Int
    let currency: String
    let otherCurrencyRecordCount: Int
    let totalCost: Int
    let maintenanceCost: Int
    let fuelCost: Int
    let expenseCost: Int
    let monthly: [MonthlyCost]
    let byType: [TypeCost]
    let byExpenseCategory: [CategoryCost]
    let vehicles: [VehicleLine]
    let recent: [RecentActivity]
    let upcoming: [UpcomingService]
    let upcomingTotal: Int
    /// 모든 차량의 날짜로 돌아오는 일, 마감 이른 순 5건
    let renewals: [UpcomingRenewal]
    let renewalTotal: Int

    nonisolated struct UpcomingRenewal: Decodable, Identifiable {
        let vehicleId: String
        let vehicleName: String
        let renewalId: String
        let kind: String
        let name: String?
        let dueDate: String
        let repeatMonths: Int?
        let overdue: Bool
        let dueSoon: Bool
        /// 지났으면 음수
        let remainingDays: Int
        var id: String { renewalId }
    }

    nonisolated struct MonthlyCost: Decodable, Identifiable {
        /// YYYY-MM
        let month: String
        let cost: Int
        let maintenanceCost: Int
        let fuelCost: Int
        let expenseCost: Int
        let count: Int
        var id: String { month }
    }

    nonisolated struct TypeCost: Decodable, Identifiable {
        let type: String
        let cost: Int
        let count: Int
        /// 금액을 적은 건수. 0 이면 cost 의 0 은 모름
        let pricedCount: Int
        /// 만든 종류는 종류마다 한 줄
        let customTypeName: String?
        var id: String { type + (customTypeName ?? "") }
    }

    nonisolated struct CategoryCost: Decodable, Identifiable {
        let category: String
        let cost: Int
        let count: Int
        var id: String { category }
    }

    nonisolated struct VehicleLine: Codable, Identifiable {
        let id: String
        let plateNumber: String
        let manufacturer: String
        let modelName: String
        /// 차체 색 이름. 모르면 null
        let color: String?
        let odometer: Int
        let maintenanceCount: Int
        let lastServiceDate: String?
        let averageEfficiency: Double?
        let overdueServiceCount: Int
        let dueSoonServiceCount: Int
        /// 충전 구간 평균 전비(km/kWh)
        let averageElectricEfficiency: Double?
        /// COMBUSTION · ELECTRIC · PLUG_IN_HYBRID. 옛 서버면 없음
        let powertrain: String?
        /// 공유받은 차의 주인 닉네임. 내 차면 nil
        var ownerNickname: String? = nil
        /// 이 차의 다음 정비 전부. 홈의 주행선. 옛 서버면 없음
        var nextServices: [RoadService]? = nil

        var isElectric: Bool { powertrain == "ELECTRIC" }
    }

    nonisolated struct RoadService: Codable {
        let type: String
        let customTypeName: String?
        let overdue: Bool
        let dueSoon: Bool
        /// 지났으면 음수
        let remainingKm: Int?
        let remainingDays: Int?
    }

    nonisolated struct RecentActivity: Decodable, Identifiable {
        /// MAINTENANCE · FUEL · EXPENSE
        let kind: String
        let recordId: String
        let date: String
        let vehicleId: String
        let vehicleName: String
        let cost: Int?
        let currency: String
        let type: String?
        let liters: Double?
        /// 주유 기록만. FUEL · ELECTRIC
        let energy: String?
        /// 충전량(kWh)
        let kwh: Double?
        /// 지출만
        let category: String?
        /// 정비 중 만든 종류만
        let customTypeName: String?
        var id: String { kind + recordId }
    }

    nonisolated struct UpcomingService: Decodable, Identifiable {
        let vehicleId: String
        let vehicleName: String
        let type: String
        let overdue: Bool
        let dueSoon: Bool
        /// 지났으면 음수
        let remainingKm: Int?
        let remainingDays: Int?
        let nextOdometer: Int?
        let nextDate: String?
        /// 주행거리 기준에 닿을 예상 날. 날짜 기준보다 이를 때만
        let estimatedDate: String?
        let estimatedDays: Int?
        /// 만든 종류의 이름. 있으면 type 은 OTHER
        let customTypeName: String?
        var id: String { vehicleId + type + (customTypeName ?? "") }
    }
}

enum SummaryAPI {
    static func fetch() async throws(APIError) -> HomeSummary {
        try await APIClient.shared.get("/api/summary")
    }
}

// 화면 이름은 화면 쪽 격리에서(사전 조회가 메인 전용)
extension HomeSummary.TypeCost {
    var name: String { ServiceType.name(of: type, custom: customTypeName) }
}

extension HomeSummary.UpcomingService {
    var name: String { ServiceType.name(of: type, custom: customTypeName) }
}
