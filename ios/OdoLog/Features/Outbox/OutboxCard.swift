import SwiftUI

/// 보내지 못한 새 기록. 차량 상세는 그 차의 것만, 홈은 전부(차 이름과 함께)
/// 기록이 없으면 자리째 없음
struct OutboxCard: View {
    var vehicleId: String?

    @Environment(AuthStore.self) private var auth
    @Environment(\.formatter) private var f
    @State private var outbox = Outbox.shared
    @State private var pendingRemove: OutboxEntry?

    private var entries: [OutboxEntry] {
        guard let user = auth.user else { return [] }
        return outbox.entries(owner: user.email, vehicleId: vehicleId)
    }

    var body: some View {
        if !entries.isEmpty {
            Card {
                CardHeader(title: "보내지 못한 기록", description: "연결되면 적은 순서대로 서버에\u{00A0}보냅니다.\n보내기 전에는 계산과 기록 목록에 들어가지\u{00A0}않습니다.") {
                    Button("지금 보내기", systemImage: "arrow.up.circle") { flush() }
                        .labelStyle(.iconOnly)
                        .buttonStyle(.glass(.small))
                        .disabled(outbox.sending)
                }
                RowList(data: entries) { entry in
                    OutboxRow(entry: entry, showsVehicle: vehicleId == nil)
                        .contextMenu {
                            if entry.state == .uncertain {
                                Button("다시 보내기", systemImage: "arrow.clockwise") { retry(entry) }
                            }
                            Button("지우기", systemImage: "trash", role: .destructive) { pendingRemove = entry }
                        }
                }
                Text("길게 눌러 지울 수\u{00A0}있습니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.faint)
            }
            .confirmationDialog("이 기록을 지울까요?", isPresented: Binding(presenting: $pendingRemove), titleVisibility: .visible, presenting: pendingRemove) { entry in
                Button("지우기", role: .destructive) {
                    outbox.remove(entry.id)
                    pendingRemove = nil
                }
                Button("취소", role: .cancel) { pendingRemove = nil }
            } message: { _ in
                Text("서버에 보내지 않은 기록이라 지우면 되돌릴 수\u{00A0}없습니다.")
            }
        }
    }

    private func flush() {
        guard let user = auth.user else { return }
        Task { await outbox.flush(for: user) }
    }

    private func retry(_ entry: OutboxEntry) {
        guard let user = auth.user else { return }
        Task { await outbox.retry(entry.id, user: user) }
    }
}

/// 줄 하나. 종류 · 날짜, 아래에 주행거리 · 금액, 그 아래 상태
private struct OutboxRow: View {
    let entry: OutboxEntry
    let showsVehicle: Bool
    @Environment(\.formatter) private var f

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(title)
                    .type(.body)
                    .foregroundStyle(Odo.strong)
                Spacer(minLength: 8)
                Text(f.date(day))
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            }
            if !facts.isEmpty {
                Text(facts.joinedUnbroken())
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            }
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Tag(text: stateLabel, emphasized: entry.state != .waiting)
                if let note = stateNote {
                    Text(note)
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .monospacedDigit()
        .accessibilityElement(children: .combine)
    }

    private var title: String {
        let kind: String = switch entry.payload {
        case let .fuel(request):
            request.energy == "ELECTRIC" ? String(localized: "충전", bundle: .app) : String(localized: "주유", bundle: .app)
        case let .maintenance(request, customName):
            ServiceType.name(of: request.type, custom: customName)
        case let .expense(request):
            ExpenseCategory.name(of: request.category)
        }
        return showsVehicle ? "\(kind) · \(entry.vehicleName)" : kind
    }

    private var day: String {
        switch entry.payload {
        case let .fuel(request): return request.fueledAt
        case let .maintenance(request, _): return request.serviceDate
        case let .expense(request): return request.expenseDate
        }
    }

    private var facts: [String] {
        var parts: [String] = []
        if let km = entry.odometer { parts.append(f.distance(km)) }
        switch entry.payload {
        case let .fuel(request):
            if let liters = request.liters { parts.append(f.liters(liters)) }
            if let fuelType = request.fuelType { parts.append(FuelType.label(fuelType)) }
            if let kwh = request.kwh { parts.append(f.kwh(kwh)) }
            if let cost = request.totalCost { parts.append(f.money(cost, currency: entry.currency)) }
        case let .maintenance(request, _):
            if let cost = request.cost { parts.append(f.money(cost, currency: entry.currency)) }
        case let .expense(request):
            parts.append(f.money(request.amount, currency: entry.currency))
        }
        return parts
    }

    private var stateLabel: String {
        switch entry.state {
        case .waiting: return String(localized: "보낼 차례", bundle: .app)
        case .uncertain: return String(localized: "확인 필요", bundle: .app)
        case .rejected: return String(localized: "보내지 못함", bundle: .app)
        }
    }

    private var stateNote: String? {
        switch entry.state {
        case .waiting:
            return nil
        case .uncertain:
            return String(localized: "보내던 중 연결이 끊겨 서버에 들어갔는지\u{00A0}모릅니다.\n기록 목록에 없으면 길게 눌러 다시\u{00A0}보내세요.", bundle: .app)
        case .rejected:
            if entry.errorCode == Outbox.currencyChanged {
                return String(localized: "적은 뒤 통화 설정이 바뀌어 보내지\u{00A0}않았습니다.\n지우고 다시\u{00A0}적어 주세요.", bundle: .app)
            }
            let error = APIError.server(
                status: entry.errorStatus ?? 400,
                body: ErrorResponse(code: entry.errorCode, message: nil, field: entry.errorField, retryAfterMinutes: nil)
            )
            return error.displayMessage
        }
    }
}
