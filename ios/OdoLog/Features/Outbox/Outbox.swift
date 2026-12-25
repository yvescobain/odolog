import Foundation
import Observation

/// 연결 없이 저장한 새 기록 하나. 서버에 닿기 전까지 기기에만 있음
nonisolated struct OutboxEntry: Codable, Identifiable {
    enum Payload: Codable {
        case fuel(FuelRecordRegisterRequest)
        /// 만든 종류의 이름. 기본 종류는 nil(보일 때 그 언어로)
        case maintenance(MaintenanceRecordRegisterRequest, customName: String?)
        case expense(ExpenseRegisterRequest)
    }

    enum State: String, Codable {
        /// 보낼 차례를 기다림
        case waiting
        /// 번호 없이 보내다 끊긴 옛 기록. 서버에 들어갔는지 몰라 저절로 다시 보내지 않음
        /// 지금은 번호가 있어 끊겨도 waiting 으로 남아 다시 보냄
        case uncertain
        /// 서버가 거절. 다시 보내도 같은 답
        case rejected
    }

    /// 서버에 보내는 번호이기도 함. 몇 번을 보내도 한 건
    let id: UUID
    /// 적은 계정의 이메일. 다른 계정으로는 보내지 않음
    let owner: String
    let vehicleId: String
    let vehicleName: String
    /// 적을 때의 통화. 금액의 뜻이 여기에 묶임
    let currency: String
    let createdAt: Date
    let payload: Payload
    var state: State = .waiting
    var errorStatus: Int?
    var errorCode: String?
    var errorField: String?

    /// 금액을 적었는지. 통화가 바뀌면 보내지 않는 기준
    var hasMoney: Bool {
        switch payload {
        case let .fuel(request): return request.totalCost != nil
        case let .maintenance(request, _): return request.cost != nil
        case .expense: return true
        }
    }

    /// 차량 주행거리를 올리는 값. 지출은 없음
    var odometer: Int? {
        switch payload {
        case let .fuel(request): return request.odometer
        case let .maintenance(request, _): return request.serviceOdometer
        case .expense: return nil
        }
    }
}

/// 보내지 못한 새 기록의 줄. 연결되면 적은 순서대로 보냄
/// 고치기·지우기는 줄에 넣지 않음(서버의 지금 값을 봐야 하는 일)
@Observable
final class Outbox {
    static let shared = Outbox()

    /// 통화가 바뀌어 보내지 않은 기록의 표시. 서버 코드와 겹치지 않는 이름
    static let currencyChanged = "OUTBOX_CURRENCY_CHANGED"

    private(set) var entries: [OutboxEntry] = []
    private(set) var sending = false
    /// 하나라도 보내면 오름. 화면이 다시 읽는 신호
    private(set) var deliveredRevision = 0

    private let fileURL: URL

    private init() {
        let folder = (try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true))
            ?? FileManager.default.temporaryDirectory
        fileURL = folder.appending(path: "outbox.json")
        if let data = try? Data(contentsOf: fileURL) {
            entries = (try? JSONDecoder().decode([OutboxEntry].self, from: data)) ?? []
        }
    }

    func entries(owner: String, vehicleId: String? = nil) -> [OutboxEntry] {
        entries.filter { $0.owner == owner && (vehicleId == nil || $0.vehicleId == vehicleId) }
    }

    /// id 는 첫 시도에 쓴 번호. 그 요청이 서버에 닿았어도 다시 보낼 때 같은 기록이 됨
    func add(_ payload: OutboxEntry.Payload, id: UUID, vehicle: VehicleResponse, user: UserResponse) {
        entries.append(OutboxEntry(
            id: id, owner: user.email, vehicleId: vehicle.id, vehicleName: vehicle.displayName,
            // 기록의 통화는 차 주인의 설정(공유받은 차)
            currency: vehicle.currency ?? user.currency, createdAt: Date(), payload: payload
        ))
        save()
        retryLater(user)
    }

    /// 연결은 있는데 답만 끊긴 경우 연결이 돌아왔다는 신호가 없음. 조금 뒤부터 세 번
    private func retryLater(_ user: UserResponse) {
        Task {
            for delay in [5, 20, 60] {
                try? await Task.sleep(for: .seconds(delay))
                // 그 사이 로그아웃했거나 다른 계정이면 그만
                guard OfflineCache.user?.email == user.email,
                      entries.contains(where: { $0.owner == user.email && $0.state == .waiting }) else { return }
                await flush(for: user)
            }
        }
    }

    func remove(_ id: UUID) {
        entries.removeAll { $0.id == id }
        save()
    }

    /// 탈퇴. 그 계정의 기록은 보낼 곳이 없음
    func removeAll(owner: String) {
        entries.removeAll { $0.owner == owner }
        save()
    }

    /// 기록 목록에 없는 것을 사용자가 확인한 뒤 다시 보냄
    func retry(_ id: UUID, user: UserResponse) async {
        guard let index = entries.firstIndex(where: { $0.id == id }) else { return }
        entries[index].state = .waiting
        save()
        await flush(for: user)
    }

    /// 보낼 것이 남은 차의 주행거리를 줄의 값까지 올림. 다음 폼의 판정 기준
    func lifted(_ vehicle: VehicleResponse, owner: String) -> VehicleResponse {
        let highest = entries(owner: owner, vehicleId: vehicle.id)
            .filter { $0.state != .rejected }
            .compactMap(\.odometer)
            .max() ?? 0
        return highest > vehicle.odometer ? vehicle.with(odometer: highest) : vehicle
    }

    /// 적은 순서대로 보냄. 연결이 없으면 멈추고, 거절된 것은 표시하고 다음으로
    func flush(for user: UserResponse) async {
        guard !sending else { return }
        sending = true
        defer { sending = false }

        var delivered = false
        let ids = entries.filter { $0.owner == user.email && $0.state == .waiting }.map(\.id)
        sendLoop: for id in ids {
            guard let entry = entries.first(where: { $0.id == id }), entry.state == .waiting else { continue }
            // 서버는 차 주인의 지금 통화로 받음. 그사이 바꿨으면 금액이 다른 돈이 됨
            if entry.hasMoney, entry.currency != (OfflineCache.vehicle(entry.vehicleId)?.currency ?? user.currency) {
                mark(id, .rejected, status: nil, code: Self.currencyChanged, field: nil)
                continue
            }
            do throws(APIError) {
                try await send(entry)
                remove(id)
                delivered = true
            } catch {
                switch error {
                // 답을 못 받았어도 번호가 같아 다음에 다시 보내면 됨
                case .offline, .network, .cancelled:
                    break sendLoop
                case let .server(status, body):
                    // 세션·서버 사정·동시 수정은 나중에 다시. 나머지는 같은 요청이면 같은 답
                    if status == 401 || status == 429 || status >= 500
                        || body?.code == "CONCURRENT_UPDATE" || body?.code == "CSRF_REJECTED" {
                        break sendLoop
                    }
                    mark(id, .rejected, status: status, code: body?.code, field: body?.field)
                }
            }
        }
        if delivered { deliveredRevision += 1 }
    }

    private func send(_ entry: OutboxEntry) async throws(APIError) {
        let key = entry.id.uuidString
        switch entry.payload {
        case let .fuel(request): _ = try await FuelAPI.register(entry.vehicleId, request, saveKey: key)
        case let .maintenance(request, _): _ = try await MaintenanceAPI.register(entry.vehicleId, request, saveKey: key)
        case let .expense(request): _ = try await ExpensesAPI.register(entry.vehicleId, request, saveKey: key)
        }
    }

    private func mark(_ id: UUID, _ state: OutboxEntry.State, status: Int?, code: String?, field: String?) {
        guard let index = entries.firstIndex(where: { $0.id == id }) else { return }
        entries[index].state = state
        entries[index].errorStatus = status
        entries[index].errorCode = code
        entries[index].errorField = field
        save()
    }

    /// 기기를 잠근 뒤에도 백그라운드에서 읽히게, 첫 잠금 해제 뒤 보호
    private func save() {
        guard let data = try? JSONEncoder().encode(entries) else { return }
        try? data.write(to: fileURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}

extension VehicleResponse {
    /// 주행거리만 바꾼 사본
    func with(odometer: Int) -> VehicleResponse {
        VehicleResponse(
            id: id, plateNumber: plateNumber, manufacturer: manufacturer, modelName: modelName, modelYear: modelYear,
            odometer: odometer, color: color, powertrain: powertrain,
            overdueServiceCount: overdueServiceCount, dueSoonServiceCount: dueSoonServiceCount,
            role: role, ownerNickname: ownerNickname, currency: currency, fuelType: fuelType
        )
    }
}
