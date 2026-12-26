import SwiftUI

/// 홈. 0대면 등록 권유, 아니면 요약(계산은 서버, GET /api/summary 한 번)
/// 순서는 웹 Dashboard 와 같음: 다가오는 정비 → 통계 → 월별 → 종류별 → 최근 → 차량별
struct DashboardView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(AppRouter.self) private var router
    @Environment(\.formatter) private var f

    @State private var path = NavigationPath()
    @State private var loader = Loader<HomeSummary>()
    @State private var registering = false
    @State private var outbox = Outbox.shared

    var body: some View {
        NavigationStack(path: $path) {
            LoadStateView(loader: loader, retry: reload) { summary in
                if summary.vehicleCount == 0 {
                    empty
                } else {
                    content(summary)
                }
            }
            .navigationDestination(for: VehicleRoute.self) { route in
                VehicleDetailView(vehicleId: route.id)
            }
            .sheet(isPresented: $registering) {
                VehicleFormView(mode: .register) { saved in
                    path.append(VehicleRoute(id: saved.id))
                }
            }
            .task { await reload() }
            .refreshable { await reload() }
            // 기기에 남았던 새 기록이 들어가면 합계가 바뀜
            .onChange(of: outbox.deliveredRevision) { Task { await reload() } }
        }
    }

    private func reload() async {
        await loader.load { try await SummaryAPI.fetch() }
        // 등록·삭제 뒤 탭 바 위 기록 적기 메뉴와 아이콘 빠른 동작을 맞춤
        if let summary = loader.value { QuickActions.update(summary.vehicles) }
    }

    private var nickname: String { auth.user?.nickname ?? "" }

    private var empty: some View {
        Screen(eyebrow: String(localized: "차고", bundle: .app), title: String(localized: "내 차고", bundle: .app),
             description: String(localized: "차량을 등록하면 여기에 통계가\u{00A0}모입니다.", bundle: .app)) {
            Card {
                EmptyState(
                    symbol: "car",
                    title: String(localized: "아직 등록된 차량이 없습니다", bundle: .app),
                    message: String(localized: "새 차가 아니어도\u{00A0}됩니다.\n지금 타는 차와 현재 주행거리만 적으면 시작할 수 있고, 주유·정비를 적을 때마다 이 화면에\u{00A0}쌓입니다.", bundle: .app),
                    companion: CompanionLook(auth.user)
                ) {
                    Button("첫 차량 등록하기") { registering = true }
                        .buttonStyle(.primary)
                }
            }
        }
    }

    private func content(_ s: HomeSummary) -> some View {
        Screen(
            eyebrow: String(localized: "개요", bundle: .app),
            title: String(localized: "\(nickname)님의 차고", bundle: .app),
            // 캐릭터의 한마디가 설명을 대신함. 숨겼을 때만
            description: CompanionLook(auth.user).isHidden ? GarageEnergy(s.vehicles).pageDescription : nil,
            usesColumns: true
        ) {
            // 한 대면 그 차로, 여러 대면 목록으로
            Button(s.vehicles.count == 1 ? "기록하러 가기" : "내 차량") {
                if s.vehicles.count == 1 {
                    path.append(VehicleRoute(id: s.vehicles[0].id))
                } else {
                    router.tab = .vehicles
                }
            }
            .buttonStyle(.glass(.small))
        } content: {
            // 왼쪽은 할 일, 오른쪽은 쌓인 숫자
            AdaptiveColumns {
                // 연결이 없을 때 적어 둔 새 기록. 모든 차의 것
                OutboxCard()
                GarageCompanion(summary: s) { vehicleId, service in
                    // 홈 위에 얹음. 적고 뒤로 오면 캐릭터가 기뻐함
                    router.pendingForm = .init(vehicleId: vehicleId, kind: .maintenance, service: service)
                    path.append(VehicleRoute(id: vehicleId))
                }
                GarageRoads(vehicles: s.vehicles)
                UpcomingCard(summary: s)
                // 일정을 적은 적이 없으면 카드째 숨김
                if !s.renewals.isEmpty {
                    RenewalsCard(summary: s)
                }
            } trailing: {
                VStack(alignment: .leading, spacing: 10) {
                    StatTiles(summary: s)
                    // 통화가 다른 기록은 더할 수 없어 뺌. 말없이 빼지 않음
                    if s.otherCurrencyRecordCount > 0 {
                        Text("통화가 \(s.currency) 가 아닌 기록 \(f.count(s.otherCurrencyRecordCount))건은 금액 합계와 차트에서\u{00A0}뺐습니다.")
                            .type(.caption)
                            .foregroundStyle(Odo.muted)
                    }
                }

                MonthlyCostCard(monthly: s.monthly, currency: s.currency, energy: GarageEnergy(s.vehicles))
                TypeCostCard(byType: s.byType, currency: s.currency, energy: GarageEnergy(s.vehicles),
                             hasRecords: s.vehicles.contains { $0.maintenanceCount > 0 })
                // 지출을 적은 적이 없으면 카드째 숨김
                if !s.byExpenseCategory.isEmpty {
                    ExpenseCategoryCard(byCategory: s.byExpenseCategory, currency: s.currency, energy: GarageEnergy(s.vehicles))
                }
                RecentCard(recent: s.recent)
                VehicleBreakdownCard(vehicles: s.vehicles)
            }
        }
    }
}

// MARK: - 다가오는 정비

private struct UpcomingCard: View {
    let summary: HomeSummary
    @Environment(\.formatter) private var f

    /// 정비 기록이 하나도 없는 차. 여기 안 나오는 이유를 밝힘
    private var unrecorded: [HomeSummary.VehicleLine] {
        summary.vehicles.filter { $0.maintenanceCount == 0 }
    }

    var body: some View {
        Card(title: "다가오는 정비", description: "모든 차량에서 급한 것부터 보여\u{00A0}줍니다.\n권장 주기와 마지막 정비로\u{00A0}계산합니다.") {
            if summary.upcoming.isEmpty {
                VStack(alignment: .leading, spacing: 14) {
                    Text("정비 기록을 하나 적으면 다음 교환 시점을 여기서 알려\u{00A0}드립니다.\n언제 했는지만 알아도\u{00A0}됩니다.")
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                    if let first = summary.vehicles.first {
                        NavigationLink(value: VehicleRoute(id: first.id)) {
                            Text("정비 적으러 가기")
                        }
                        .buttonStyle(.glass(.small))
                    }
                }
            } else {
                VStack(alignment: .leading, spacing: 0) {
                    RowList(data: summary.upcoming) { item in
                        NavigationLink(value: VehicleRoute(id: item.vehicleId)) {
                            UpcomingRow(item: item)
                        }
                        .buttonStyle(.row)
                    }
                    if summary.upcomingTotal > summary.upcoming.count {
                        Text("그 밖의 \(f.count(summary.upcomingTotal - summary.upcoming.count))건은 차량 화면의 다음 정비 시점에\u{00A0}있습니다.")
                            .type(.caption)
                            .foregroundStyle(Odo.muted)
                            .padding(.top, 6)
                    }
                }
            }
            if !unrecorded.isEmpty && !summary.upcoming.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    Hairline()
                    Text("정비 기록이 아직 없는 차 \(f.count(unrecorded.count))대 — 기록하면 여기에 함께\u{00A0}나옵니다.")
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(unrecorded) { line in
                                NavigationLink(value: VehicleRoute(id: line.id)) {
                                    Text("\(line.manufacturer) \(line.modelName)")
                                }
                                .buttonStyle(.glass(.small))
                            }
                        }
                    }
                }
            }
        }
    }
}

// MARK: - 다가오는 일정

private struct RenewalsCard: View {
    let summary: HomeSummary
    @Environment(\.formatter) private var f

    var body: some View {
        Card(title: "다가오는 일정", description: "모든 차량의 마감을 이른 순으로 보여\u{00A0}줍니다.\n했음은 차량 화면에서\u{00A0}누릅니다.") {
            VStack(alignment: .leading, spacing: 0) {
                RowList(data: summary.renewals) { item in
                    NavigationLink(value: VehicleRoute(id: item.vehicleId)) {
                        HStack(alignment: .top, spacing: 12) {
                            SymbolCircle(symbol: RenewalKind(rawValue: item.kind)?.symbol ?? "calendar", size: 32)
                            VStack(alignment: .leading, spacing: 3) {
                                HStack(spacing: 8) {
                                    Text(RenewalKind.title(kind: item.kind, name: item.name))
                                        .type(.body)
                                        .fontWeight(.medium)
                                        .foregroundStyle(Odo.strong)
                                    StatusBadge(overdue: item.overdue, dueSoon: item.dueSoon)
                                }
                                Text(RenewalKind.remaining(item.remainingDays, f))
                                    .type(.caption)
                                    .fontWeight(item.overdue ? .medium : .regular)
                                    .foregroundStyle(item.overdue ? Odo.strong : Odo.foreground)
                                Text("\(item.vehicleName.unbroken) · \(String(localized: "마감 \(f.date(item.dueDate))", bundle: .app).unbroken)")
                                    .type(.caption)
                                    .foregroundStyle(Odo.muted)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            .monospacedDigit()
                            Spacer(minLength: 8)
                            Image(systemName: "chevron.right")
                                .font(.footnote)
                                .foregroundStyle(Odo.faint)
                                .frame(maxHeight: .infinity)
                        }
                        .accessibilityElement(children: .combine)
                    }
                    .buttonStyle(.row)
                }
                if summary.renewalTotal > summary.renewals.count {
                    Text("그 밖의 \(f.count(summary.renewalTotal - summary.renewals.count))건은 각 차량 화면에\u{00A0}있습니다.")
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                        .padding(.top, 6)
                }
            }
        }
    }
}

private struct UpcomingRow: View {
    let item: HomeSummary.UpcomingService
    @Environment(\.formatter) private var f

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            SymbolCircle(symbol: ServiceType(rawValue: item.type)?.symbol ?? "wrench.and.screwdriver", size: 32)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 8) {
                    Text(item.name)
                        .type(.body)
                        .fontWeight(.medium)
                        .foregroundStyle(Odo.strong)
                    StatusBadge(overdue: item.overdue, dueSoon: item.dueSoon)
                }
                // 남은(지난) 양이 이 줄의 요점. 지났으면 strong
                Text(remaining)
                    .type(.caption)
                    .fontWeight(item.overdue ? .medium : .regular)
                    .foregroundStyle(item.overdue ? Odo.strong : Odo.foreground)
                Text("\(item.vehicleName.unbroken) · \(item.nextText(f))")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .monospacedDigit()
            Spacer(minLength: 8)
            Image(systemName: "chevron.right")
                .font(.footnote)
                .foregroundStyle(Odo.faint)
                .frame(maxHeight: .infinity)
        }
        .accessibilityElement(children: .combine)
    }

    private var remaining: String {
        f.remaining(overdue: item.overdue, km: item.remainingKm, days: item.remainingDays)
    }
}

// MARK: - 통계 타일

private struct StatTiles: View {
    let summary: HomeSummary
    @Environment(\.formatter) private var f

    var body: some View {
        let s = summary
        let cost = f.moneyParts(s.totalCost, currency: s.currency)
        StatGrid {
            StatTile(label: String(localized: "차량", bundle: .app), value: f.count(s.vehicleCount), unit: String(localized: "대", bundle: .app))
            StatTile(label: String(localized: "주행거리", bundle: .app), value: f.distanceNumber(s.totalOdometer),
                     unit: f.units.distanceUnit, note: String(localized: "전체 차량 합계", bundle: .app))
            StatTile(label: String(localized: "기록", bundle: .app), value: f.count(s.recordCount), unit: String(localized: "건", bundle: .app))
            StatTile(
                label: String(localized: "유지비", bundle: .app), value: cost.value, unit: cost.unit,
                // 정비·주유·지출 한 줄씩. "·" 뒤에서 어중간하게 갈리지 않게. 지출은 있을 때만
                note: ([
                    String(localized: "정비 \(f.moneyParts(s.maintenanceCost, currency: s.currency).value)", bundle: .app),
                    GarageEnergy(s.vehicles).amount(f.moneyParts(s.fuelCost, currency: s.currency).value),
                ] + (s.expenseCost > 0 ? [String(localized: "기타 \(f.moneyParts(s.expenseCost, currency: s.currency).value)", bundle: .app)] : []))
                    .map(\.unbroken).joined(separator: "\n")
            )
        }
    }
}

/// 홈 합계의 주유 단어. 전기차만이면 충전, 충전하는 차가 섞이면 주유·충전(웹 energyWord, 서버가 주유비에 충전비를 합침)
/// 합계의 주유 단어. 홈과 연간 리포트 공용
enum GarageEnergy {
    case fuel, electric, mixed

    init(_ vehicles: [HomeSummary.VehicleLine]) {
        self.init(powertrains: vehicles.map { $0.powertrain ?? "COMBUSTION" })
    }

    init(powertrains: [String]) {
        let kinds = Set(powertrains)
        if kinds == ["ELECTRIC"] { self = .electric }
        else if kinds.contains("ELECTRIC") || kinds.contains("PLUG_IN_HYBRID") { self = .mixed }
        else { self = .fuel }
    }

    var word: String {
        switch self {
        case .fuel: String(localized: "주유", bundle: .app)
        case .electric: String(localized: "충전", bundle: .app)
        case .mixed: String(localized: "주유·충전", bundle: .app)
        }
    }

    /// 화면 설명. 사전 키가 문장 하나씩이라 경우마다 통째로
    var pageDescription: String {
        switch self {
        case .fuel: String(localized: "차량과 정비·주유 기록, 들어간 유지비를 한눈에\u{00A0}봅니다.", bundle: .app)
        case .electric: String(localized: "차량과 정비·충전 기록, 들어간 유지비를 한눈에\u{00A0}봅니다.", bundle: .app)
        case .mixed: String(localized: "차량과 정비·주유·충전 기록, 들어간 유지비를 한눈에\u{00A0}봅니다.", bundle: .app)
        }
    }

    var monthlyDescription: LocalizedStringKey {
        switch self {
        case .fuel: "달마다 들어간 정비비·유류비·기타 지출의\u{00A0}합입니다."
        case .electric: "달마다 들어간 정비비·충전비·기타 지출의\u{00A0}합입니다."
        case .mixed: "달마다 들어간 정비비·주유·충전비·기타 지출의\u{00A0}합입니다."
        }
    }

    var typeDescription: LocalizedStringKey {
        switch self {
        case .fuel: "전체 기간 합계입니다.\n유류비는 포함하지 않습니다."
        case .electric: "전체 기간 합계입니다.\n충전비는 포함하지 않습니다."
        case .mixed: "전체 기간 합계입니다.\n주유·충전비는 포함하지 않습니다."
        }
    }

    var expenseDescription: LocalizedStringKey {
        switch self {
        case .fuel: "전체 기간 합계입니다.\n정비비와 유류비는 포함하지\u{00A0}않습니다."
        case .electric: "전체 기간 합계입니다.\n정비비와 충전비는 포함하지\u{00A0}않습니다."
        case .mixed: "전체 기간 합계입니다.\n정비비와 주유·충전비는 포함하지\u{00A0}않습니다."
        }
    }

    func amount(_ value: String) -> String {
        switch self {
        case .fuel: String(localized: "주유 \(value)", bundle: .app)
        case .electric: String(localized: "충전 \(value)", bundle: .app)
        case .mixed: String(localized: "주유·충전 \(value)", bundle: .app)
        }
    }
}

// MARK: - 월별 유지비

/// 홈은 지난 12개월, 연간 리포트는 그 해 1~12월
struct MonthlyCostCard: View {
    let monthly: [HomeSummary.MonthlyCost]
    let currency: String
    let energy: GarageEnergy
    var title: LocalizedStringKey = "지난 12개월 유지비"
    /// 합계가 바로 위 카드에 있으면 끔
    var showsTotal = true
    @Environment(\.formatter) private var f
    @State private var showsTable = false

    var body: some View {
        let total = monthly.reduce(0) { $0 + $1.cost }
        let hero = f.moneyParts(total, currency: currency)
        let peak = monthly.map(\.cost).max() ?? 0
        let ceiling = niceMax(Money.fromMinor(peak, currency))
        let peakIndex = peak > 0 ? monthly.firstIndex { $0.cost == peak } : nil

        Card(title: title, description: energy.monthlyDescription) {
            VStack(alignment: .leading, spacing: 28) {
                // 히어로 숫자. 맞출 상대가 없어 고정폭 숫자 미사용
                if showsTotal {
                    HeroNumber(value: Double(total), text: hero.value, unit: hero.unit, size: 36)
                }

                ZStack(alignment: .topLeading) {
                    // 눈금선 셋(꼭대기·절반·0). 전부 0원이면 0 눈금만 표기
                    VStack(spacing: 0) {
                        ForEach([ceiling, ceiling / 2, 0], id: \.self) { tick in
                            GridLine(label: peak > 0 || tick == 0 ? f.compact(tick) : "")
                                .frame(height: 0)
                            if tick != 0 { Spacer(minLength: 0) }
                        }
                    }
                    .frame(height: 150)

                    ColumnChart(
                        columns: monthly.enumerated().map { index, entry in
                            Column(
                                id: entry.month,
                                value: Money.fromMinor(entry.cost, currency),
                                // 한 칸 걸러 라벨. 이번 달(맨 끝)부터 세어 늘 보이게
                                tick: (monthly.count - 1 - index) % 2 == 0 ? f.month(entry.month) : nil,
                                detail: detail(entry)
                            )
                        },
                        floor: 0, ceiling: ceiling, height: 150,
                        labeledIndex: peakIndex,
                        label: f.compact(Money.fromMinor(peak, currency))
                    )
                    .padding(.leading, 48)
                }
                .padding(.top, 8)

                VStack(alignment: .leading, spacing: 12) {
                    // 시스템 펼침 화살표는 굵은 검정이라 보조 글자보다 무거움. 같은 회색 작은 화살표로
                    Button {
                        withAnimation(Motion.reveal) { showsTable.toggle() }
                    } label: {
                        HStack(spacing: 6) {
                            Text("표로 보기")
                            Image(systemName: "chevron.down")
                                .font(.system(size: 10, weight: .semibold))
                                .rotationEffect(.degrees(showsTable ? 180 : 0))
                        }
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityValue(showsTable ? Text("펼침") : Text("접힘"))
                    if showsTable {
                        table
                    }
                }
            }
        }
    }

    /// 말풍선과 낭독기의 이름. 달 먼저
    private func detail(_ entry: HomeSummary.MonthlyCost) -> String {
        var parts = [String(localized: "\(f.month(entry.month)) · \(f.count(entry.count))건", bundle: .app), f.money(entry.cost, currency: currency)]
        if entry.cost > 0 {
            parts.append(String(localized: "정비 \(f.money(entry.maintenanceCost, currency: currency))", bundle: .app)
                + " · " + energy.amount(f.money(entry.fuelCost, currency: currency)))
            if entry.expenseCost > 0 {
                parts[parts.count - 1] += " · " + String(localized: "기타 \(f.money(entry.expenseCost, currency: currency))", bundle: .app)
            }
        }
        return parts.joined(separator: ", ")
    }

    private var table: some View {
        // 지출을 안 쓰는 사람에게 0 만 있는 기타 칸을 보이지 않게(유지비 칸의 기타 줄과 같은 기준)
        let hasExpense = monthly.contains { $0.expenseCost > 0 }
        return Grid(alignment: .trailing, horizontalSpacing: 12, verticalSpacing: 8) {
            GridRow {
                Text("월").gridColumnAlignment(.leading)
                Text("건수")
                Text("정비")
                Text(verbatim: energy.word)
                if hasExpense { Text("기타") }
                Text("합계")
            }
            .foregroundStyle(Odo.muted)
            .fontWeight(.medium)
            Hairline()
            ForEach(monthly) { entry in
                GridRow {
                    Text(f.month(entry.month)).foregroundStyle(Odo.foreground)
                    Text(f.count(entry.count))
                    Text(f.moneyParts(entry.maintenanceCost, currency: currency).value)
                    Text(f.moneyParts(entry.fuelCost, currency: currency).value)
                    if hasExpense { Text(f.moneyParts(entry.expenseCost, currency: currency).value) }
                    Text(f.moneyParts(entry.cost, currency: currency).value).foregroundStyle(Odo.strong)
                }
                .foregroundStyle(Odo.muted)
            }
        }
        .type(.unit)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
}

// MARK: - 정비 종류별

private struct TypeCostCard: View {
    let byType: [HomeSummary.TypeCost]
    let currency: String
    let energy: GarageEnergy
    let hasRecords: Bool
    @Environment(\.formatter) private var f

    var body: some View {
        let largest = max(byType.map(\.cost).max() ?? 1, 1)
        Card(title: "정비 종류별 비용", description: energy.typeDescription) {
            if byType.isEmpty {
                // 기록은 있는데 비었으면 전부 다른 통화. 없다고 말하면 거짓
                Text(hasRecords
                     ? String(localized: "통화가 \(currency) 인 정비 비용이\u{00A0}없습니다.\n다른 통화로 적은 정비는 더하지\u{00A0}않습니다.", bundle: .app)
                     : String(localized: "아직 등록된 정비 이력이\u{00A0}없습니다.", bundle: .app))
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            } else {
                VStack(alignment: .leading, spacing: 18) {
                    ForEach(byType) { entry in
                        VStack(alignment: .leading, spacing: 8) {
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text(entry.name)
                                    .type(.body)
                                    .foregroundStyle(Odo.strong)
                                Text(countNote(entry))
                                    .type(.unit)
                                    .monospacedDigit()
                                    .foregroundStyle(Odo.muted)
                                Spacer(minLength: 12)
                                // 금액을 하나도 안 적었으면 0원이 아니라 모름
                                Text(entry.pricedCount == 0 ? String(localized: "금액 미입력", bundle: .app) : f.money(entry.cost, currency: currency))
                                    .type(.caption)
                                    .monospacedDigit()
                                    .foregroundStyle(entry.pricedCount == 0 ? Odo.muted : Odo.strong)
                                    .fixedSize()
                            }
                            RatioBar(ratio: Double(entry.cost) / Double(largest))
                        }
                        .accessibilityElement(children: .combine)
                    }
                    if byType.allSatisfy({ $0.pricedCount == 0 }) {
                        Text("정비 기록에 비용을 적으면 여기서 종류별로 더해 보여\u{00A0}드립니다.")
                            .type(.caption)
                            .foregroundStyle(Odo.muted)
                    }
                }
            }
        }
    }

    /// 일부만 금액이 있으면 합계가 무엇을 뺐는지
    private func countNote(_ entry: HomeSummary.TypeCost) -> String {
        var note = String(localized: "\(f.count(entry.count))건", bundle: .app)
        if entry.pricedCount > 0 && entry.pricedCount < entry.count {
            note += " · " + String(localized: "금액 미입력 \(f.count(entry.count - entry.pricedCount))건 제외", bundle: .app)
        }
        return note
    }
}

// MARK: - 지출 종류별

private struct ExpenseCategoryCard: View {
    let byCategory: [HomeSummary.CategoryCost]
    let currency: String
    let energy: GarageEnergy
    @Environment(\.formatter) private var f

    var body: some View {
        let largest = max(byCategory.map(\.cost).max() ?? 1, 1)
        Card(title: "지출 종류별", description: energy.expenseDescription) {
            VStack(alignment: .leading, spacing: 18) {
                ForEach(byCategory) { entry in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(ExpenseCategory.name(of: entry.category))
                                .type(.body)
                                .foregroundStyle(Odo.strong)
                            Text(String(localized: "\(f.count(entry.count))건", bundle: .app))
                                .type(.unit)
                                .monospacedDigit()
                                .foregroundStyle(Odo.muted)
                            Spacer(minLength: 12)
                            Text(f.money(entry.cost, currency: currency))
                                .type(.caption)
                                .monospacedDigit()
                                .foregroundStyle(Odo.strong)
                                .fixedSize()
                        }
                        RatioBar(ratio: Double(entry.cost) / Double(largest))
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}

// MARK: - 최근 활동

private struct RecentCard: View {
    let recent: [HomeSummary.RecentActivity]
    @Environment(\.formatter) private var f

    var body: some View {
        Card(title: "최근 활동") {
            if recent.isEmpty {
                Text("아직 등록된 기록이\u{00A0}없습니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            } else {
                RowList(data: recent) { item in
                    NavigationLink(value: VehicleRoute(id: item.vehicleId)) {
                        row(item)
                    }
                    .buttonStyle(.row)
                }
            }
        }
    }

    private func symbol(_ item: HomeSummary.RecentActivity) -> String {
        if let type = item.type { return ServiceType(rawValue: type)?.symbol ?? "wrench.and.screwdriver" }
        if let category = item.category { return ExpenseCategory(rawValue: category)?.symbol ?? "receipt" }
        return item.energy == "ELECTRIC" ? "bolt.car" : "fuelpump"
    }

    private func title(_ item: HomeSummary.RecentActivity) -> String {
        if let type = item.type { return ServiceType.name(of: type, custom: item.customTypeName) }
        if let category = item.category { return ExpenseCategory.name(of: category) }
        return item.energy == "ELECTRIC" ? String(localized: "충전", bundle: .app) : String(localized: "주유", bundle: .app)
    }

    private func row(_ item: HomeSummary.RecentActivity) -> some View {
        HStack(alignment: .top, spacing: 12) {
            // 정비는 종류 아이콘, 지출은 지출 종류 아이콘, 주유는 주유기
            SymbolCircle(symbol: symbol(item), size: 32)
            AdaptiveStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(alignment: .firstTextBaseline, spacing: 0) {
                        Text(title(item))
                            .type(.body)
                            .foregroundStyle(Odo.strong)
                        // 주유는 넣은 양
                        if let liters = item.liters {
                            Text(" · \(f.liters(liters))")
                                .type(.caption)
                                .monospacedDigit()
                                .foregroundStyle(Odo.muted)
                        }
                        if let kwh = item.kwh {
                            Text(" · \(f.kwh(kwh))")
                                .type(.caption)
                                .monospacedDigit()
                                .foregroundStyle(Odo.muted)
                        }
                    }
                    Text(item.vehicleName)
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                        .lineLimit(1)
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 3) {
                    // 금액 없음은 기호 대신 글자로. 기록마다 자기 통화
                    if let cost = item.cost {
                        Text(f.money(cost, currency: item.currency))
                            .type(.body)
                            .foregroundStyle(Odo.strong)
                    } else {
                        Text("금액 미입력")
                            .type(.caption)
                            .foregroundStyle(Odo.muted)
                    }
                    Text(f.date(item.date))
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                }
                .monospacedDigit()
            }
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - 차량별

private struct VehicleBreakdownCard: View {
    let vehicles: [HomeSummary.VehicleLine]
    @Environment(\.formatter) private var f

    var body: some View {
        Card(title: "차량별") {
            RowList(data: vehicles) { line in
                NavigationLink(value: VehicleRoute(id: line.id)) {
                    row(line)
                }
                .buttonStyle(.row)
            }
        }
    }

    private func row(_ line: HomeSummary.VehicleLine) -> some View {
        AdaptiveStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text("\(line.manufacturer) \(line.modelName)")
                    .type(.body)
                    .foregroundStyle(Odo.strong)
                    .lineLimit(2)
                // 지난 정비 표시. 빨강 대신 테두리
                if line.overdueServiceCount > 0 || line.dueSoonServiceCount > 0 {
                    HStack(spacing: 6) {
                        if line.overdueServiceCount > 0 {
                            StatusBadge(overdue: true, dueSoon: false,
                                        overdueText: String(localized: "정비 \(f.count(line.overdueServiceCount))건 지남", bundle: .app))
                        }
                        if line.dueSoonServiceCount > 0 {
                            StatusBadge(overdue: false, dueSoon: true,
                                        dueSoonText: String(localized: "정비 \(f.count(line.dueSoonServiceCount))건 곧", bundle: .app))
                        }
                    }
                }
                // 번호판·건수 한 줄, 마지막 정비 한 줄
                Text(caption(line))
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .lineLimit(1)
                Text(line.lastServiceDate.map { String(localized: "마지막 정비 \(f.date($0))", bundle: .app) } ?? String(localized: "정비 이력 없음", bundle: .app))
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .lineLimit(1)
            }
            .monospacedDigit()
            Spacer(minLength: 8)
            // 숫자 둘은 오른쪽에. 주행거리 아래 평균 연비
            VStack(alignment: .trailing, spacing: 3) {
                Text(f.distance(line.odometer))
                    .type(.body)
                    .foregroundStyle(Odo.strong)
                if let efficiency = line.averageEfficiency {
                    Text(f.efficiency(efficiency))
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                }
                if let efficiency = line.averageElectricEfficiency {
                    Text(f.electricEfficiency(efficiency))
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                }
            }
            .monospacedDigit()
            .fixedSize()
        }
        .accessibilityElement(children: .combine)
    }

    /// 번호판 · (공유한 사람) · 정비 n건
    private func caption(_ line: HomeSummary.VehicleLine) -> String {
        [
            line.plateNumber,
            line.ownerNickname.map { String(localized: "\($0) 님이 공유함", bundle: .app) },
            String(localized: "정비 \(f.count(line.maintenanceCount))건", bundle: .app),
        ].compactMap { $0 }.joinedUnbroken()
    }
}
