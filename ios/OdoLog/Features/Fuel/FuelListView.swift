import SwiftUI

/// 주유·충전 기록 전체. 정렬은 서버 고정(주행거리 내림차순)
struct FuelListView: View {
    let vehicle: VehicleResponse

    @State private var records: [FuelRecordResponse] = []
    /// 기록 id → 사진 수. 행의 카메라 표시
    @State private var photoCounts: [String: Int] = [:]
    @State private var page = 0
    @State private var hasNext = false
    @State private var loaded = false
    @State private var error: APIError?
    @State private var editing: FuelRecordResponse?
    @State private var creating = false
    @State private var deleting: FuelRecordResponse?
    @State private var actionError: String?
    /// 지금 차량 값. 여기서 적은 기록이 주행거리를 올리면 다음 폼의 기본값·급증 판정이 따라감
    @State private var latest: VehicleResponse?

    private var current: VehicleResponse { latest ?? vehicle }

    var body: some View {
        Group {
            if !loaded, let error {
                EmptyState(symbol: "exclamationmark.circle", title: String(localized: "기록을 불러오지\u{00A0}못했습니다.", bundle: .app), message: error.displayMessage) {
                    Button("다시 시도") { Task { await reload() } }
                        .buttonStyle(.glass(.small))
                }
            } else if !loaded {
                ProgressView()
            } else if records.isEmpty {
                if vehicle.isElectric {
                    EmptyState(symbol: "bolt.car", title: String(localized: "아직 충전 기록이 없습니다", bundle: .app), message: String(localized: "두 번째 완충부터 전비가\u{00A0}계산됩니다.", bundle: .app))
                } else {
                    EmptyState(symbol: "fuelpump", title: String(localized: "아직 주유 기록이 없습니다", bundle: .app), message: String(localized: "두 번째 기록부터 연비가\u{00A0}계산됩니다.", bundle: .app))
                }
            } else {
                OdoList {
                    ForEach(records) { record in
                        Button { editing = record } label: { FuelRow(record: record, photoCount: photoCounts[record.id] ?? 0) }
                            .buttonStyle(.row)
                            .swipeActions {
                                Button("삭제", role: .destructive) { deleting = record }
                                    .tint(Odo.destructiveFill)
                            }
                    }
                    if hasNext {
                        Button("더 보기") { Task { await loadMore() } }
                            .foregroundStyle(Odo.foreground)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Odo.background)
        .navigationTitle(vehicle.isElectric ? "충전 기록" : vehicle.isPlugIn ? "주유·충전 기록" : "주유 기록")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button(vehicle.isElectric ? "충전 추가" : vehicle.isPlugIn ? "주유·충전 추가" : "주유 추가", systemImage: "plus") { creating = true }
            }
        }
        .task { await reload() }
        .refreshable { await reload() }
        // 사진은 저장과 따로 올라가므로 취소로 닫아도 수를 다시 셈
        .sheet(item: $editing, onDismiss: { Task { photoCounts = await PhotosAPI.counts(vehicle.id) } }) { record in
            FuelFormView(vehicle: current, record: record) { Task { await reload() } }
        }
        .sheet(isPresented: $creating) {
            FuelFormView(vehicle: current, record: nil) { Task { await reload() } }
        }
        .confirmationDialog(deleting?.isCharge == true ? "이 충전 기록을\u{00A0}삭제할까요?" : "이 주유 기록을\u{00A0}삭제할까요?", isPresented: Binding(presenting: $deleting), titleVisibility: .visible, presenting: deleting) { record in
            Button("삭제", role: .destructive) { delete(record) }
            Button("취소", role: .cancel) { deleting = nil }
        }
        .alert("삭제하지 못했습니다", isPresented: Binding(presenting: $actionError)) {
            Button("확인") { actionError = nil }
        } message: {
            Text(actionError ?? "")
        }
    }

    private func reload() async {
        do {
            async let list = FuelAPI.list(vehicle.id, page: 0)
            async let fetched = VehiclesAPI.fetch(vehicle.id)
            let first = try await list
            latest = try await fetched
            records = first.items
            photoCounts = await PhotosAPI.counts(vehicle.id)
            page = 0
            hasNext = first.hasNext
            loaded = true
            error = nil
        } catch {
            // 화면을 떠나 취소된 조회는 오류로 보이지 않게
            if case .cancelled = error.api { return }
            self.error = error.api
        }
    }

    private func loadMore() async {
        guard let next = try? await FuelAPI.list(vehicle.id, page: page + 1) else { return }
        let known = Set(records.map(\.id))
        records += next.items.filter { !known.contains($0.id) }
        page += 1
        hasNext = next.hasNext
    }

    private func delete(_ record: FuelRecordResponse) {
        deleting = nil
        Task {
            do throws(APIError) {
                try await FuelAPI.delete(vehicle.id, record.id)
                // 앞뒤 기록의 연비가 바뀌므로 다시 읽음
                await reload()
            } catch {
                actionError = error.displayMessage
            }
        }
    }
}

/// 연비 카드. 평균(히어로)·합계 격자·구간 추이·기준점(웹 FuelSummaryCard)
struct FuelSummaryCard: View {
    let vehicleId: String
    let summary: FuelSummaryResponse
    /// 플러그인이면 합계 칸에 충전량을 함께
    var plugIn = false
    let onChanged: () -> Void

    /// 바깥 건수는 충전까지 합친 값이라 주유만 다시 셈
    private var fuelCount: Int { summary.recordCount - (summary.electric?.recordCount ?? 0) }

    @Environment(\.formatter) private var f
    @State private var confirmReset = false
    @State private var pending = false
    @State private var actionError: String?

    var body: some View {
        Card {
            CardHeader(title: "연비") {
                if summary.resetPointId != nil {
                    Button(pending ? "처리 중" : "초기화 해제") { setResetPoint(summary.resetPointId, on: false) }
                        .buttonStyle(.glass(.small))
                        .disabled(pending)
                } else if summary.latestRecordId != nil {
                    Button(pending ? "처리 중" : "연비 초기화") { confirmReset = true }
                        .buttonStyle(.glass(.small))
                        .disabled(pending)
                }
            }

            VStack(alignment: .leading, spacing: 20) {
                if let average = summary.averageEfficiency {
                    VStack(alignment: .leading, spacing: 8) {
                        HeroNumber(value: average, text: f.efficiencyNumber(average, digits: 2), unit: f.units.efficiencyUnit, size: 52)
                        if summary.resetPointId != nil {
                            note("연비 초기화 이후 구간만 계산한\u{00A0}값입니다.")
                        }
                    }
                } else {
                    note(verbatim: emptyMessage)
                }

                if summary.excludedSegmentCount > 0 {
                    note("계산할 수 없는 구간 \(f.count(summary.excludedSegmentCount))곳을 평균에서\u{00A0}뺐습니다.\n목록에서 ‘확인 필요’가 붙은 기록의 주행거리나 주유량을 확인해\u{00A0}주세요.")
                }
                if summary.longSegmentCount > 0 {
                    note("주유 기록이 빠진 것으로 보이는 구간 \(f.count(summary.longSegmentCount))곳을 평균에서\u{00A0}뺐습니다.\n목록에서 ‘기록 빠짐?’이 붙은 구간의 기록을 채워 넣으면 다시\u{00A0}계산됩니다.")
                }
                if summary.otherCurrencyRecordCount > 0 {
                    note("통화가 \(summary.currency) 가 아닌 기록 \(f.count(summary.otherCurrencyRecordCount))건은 총 유류비에서\u{00A0}뺐습니다.")
                }

                if summary.recordCount > 0 {
                    StatGrid {
                        SmallStat(label: String(localized: "기록", bundle: .app), value: String(localized: "\(f.count(summary.recordCount))건", bundle: .app))
                        SmallStat(label: String(localized: "주행", bundle: .app), value: summary.totalDistance.map(f.distance) ?? "—")
                        SmallStat(label: String(localized: "주유량", bundle: .app), value: summary.totalLiters.map(f.liters) ?? "—")
                        if plugIn {
                            SmallStat(label: String(localized: "충전량", bundle: .app), value: summary.electric?.totalKwh.map(f.kwh) ?? "—")
                        }
                        SmallStat(label: plugIn ? String(localized: "총 주유·충전비", bundle: .app) : String(localized: "총 유류비", bundle: .app), value: summary.totalCost.map { f.money($0, currency: summary.currency) } ?? "—")
                    }
                    note("합계에는 연비를 낼 수 없는 기록도 들어\u{00A0}있습니다.")
                }

                if summary.trend.count >= 2 {
                    EfficiencyTrend(trend: summary.trend, averageEfficiency: summary.averageEfficiency)
                }
            }
        }
        .confirmationDialog("연비를 초기화할까요?", isPresented: $confirmReset, titleVisibility: .visible) {
            Button("연비 초기화") { setResetPoint(summary.latestRecordId, on: true) }
        } message: {
            Text("지금까지의 기록을 연비 계산에서 빼고 다시\u{00A0}셉니다.\n계속할까요?")
        }
        .alert("연비 초기화에 실패했습니다.", isPresented: Binding(presenting: $actionError)) {
            Button("확인") { actionError = nil }
        } message: {
            Text(actionError ?? "")
        }
    }

    private var emptyMessage: String {
        if fuelCount == 0 {
            return String(localized: "아직 주유 기록이\u{00A0}없습니다.\n두 번째 기록부터 연비가\u{00A0}계산됩니다.", bundle: .app)
        }
        if summary.resetPointId != nil {
            return String(localized: "연비를 초기화했습니다.\n이후 가득 채운 주유부터 다시\u{00A0}계산합니다.", bundle: .app)
        }
        if fuelCount == 1 {
            return String(localized: "첫 주유 기록은 기준점이\u{00A0}됩니다.\n다음 주유 기록부터 연비를\u{00A0}계산합니다.", bundle: .app)
        }
        return String(localized: "아직 연비를 계산할 수 있는 구간이\u{00A0}없습니다.\n주행거리가 늘고 주유량이 적힌 기록이 두 건 이어져야\u{00A0}계산됩니다.", bundle: .app)
    }

    private func note(_ key: LocalizedStringKey) -> some View {
        styledNote(Text(key))
    }

    /// 이미 번역한 문장
    private func note(verbatim text: String) -> some View {
        styledNote(Text(verbatim: text))
    }

    private func styledNote(_ text: Text) -> some View {
        text
            .type(.caption)
            .foregroundStyle(Odo.muted)
            .lineSpacing(3)
            .fixedSize(horizontal: false, vertical: true)
    }

    private func setResetPoint(_ recordId: String?, on: Bool) {
        guard let recordId else { return }
        pending = true
        Task {
            defer { pending = false }
            do throws(APIError) {
                _ = try await FuelAPI.update(vehicleId, recordId, .init(resetPoint: on))
                onChanged()
            } catch {
                actionError = error.displayMessage
            }
        }
    }
}

/// 전비 카드. 충전만의 평균·추이·기준점. 전기차면 합계 격자까지(연비 카드가 없어서)
struct ElectricSummaryCard: View {
    let vehicleId: String
    let summary: FuelSummaryResponse
    let electric: ElectricSummary
    /// 전기차면 true. 플러그인은 합계를 연비 카드가 보임
    var showTotals = false
    let onChanged: () -> Void

    @Environment(\.formatter) private var f
    @State private var confirmReset = false
    @State private var pending = false
    @State private var actionError: String?

    var body: some View {
        Card {
            CardHeader(title: "전비") {
                if electric.resetPointId != nil {
                    Button(pending ? "처리 중" : "초기화 해제") { setResetPoint(electric.resetPointId, on: false) }
                        .buttonStyle(.glass(.small))
                        .disabled(pending)
                } else if electric.latestRecordId != nil {
                    Button(pending ? "처리 중" : "전비 초기화") { confirmReset = true }
                        .buttonStyle(.glass(.small))
                        .disabled(pending)
                }
            }

            VStack(alignment: .leading, spacing: 20) {
                if let average = electric.averageEfficiency {
                    let value = Units.fromKmPerKwh(average, f.units)
                    VStack(alignment: .leading, spacing: 8) {
                        HeroNumber(value: average, text: value.isFinite ? f.number(value, digits: 2) : "—", unit: f.units.electricEfficiencyUnit, size: 52)
                        if electric.resetPointId != nil {
                            note("전비 초기화 이후 구간만 계산한\u{00A0}값입니다.")
                        }
                    }
                } else {
                    note(verbatim: emptyMessage)
                }

                if electric.excludedSegmentCount > 0 {
                    note("계산할 수 없는 구간 \(f.count(electric.excludedSegmentCount))곳을 평균에서\u{00A0}뺐습니다.\n목록에서 ‘확인 필요’가 붙은 기록의 주행거리나 충전량을 확인해\u{00A0}주세요.")
                }
                if electric.longSegmentCount > 0 {
                    note("충전 기록이 빠진 것으로 보이는 구간 \(f.count(electric.longSegmentCount))곳을 평균에서\u{00A0}뺐습니다.\n목록에서 ‘기록 빠짐?’이 붙은 구간의 기록을 채워 넣으면 다시\u{00A0}계산됩니다.")
                }
                if showTotals, summary.otherCurrencyRecordCount > 0 {
                    note("통화가 \(summary.currency) 가 아닌 기록 \(f.count(summary.otherCurrencyRecordCount))건은 총 충전비에서\u{00A0}뺐습니다.")
                }

                if showTotals, summary.recordCount > 0 {
                    StatGrid {
                        SmallStat(label: String(localized: "기록", bundle: .app), value: String(localized: "\(f.count(summary.recordCount))건", bundle: .app))
                        SmallStat(label: String(localized: "주행", bundle: .app), value: summary.totalDistance.map(f.distance) ?? "—")
                        SmallStat(label: String(localized: "충전량", bundle: .app), value: electric.totalKwh.map(f.kwh) ?? "—")
                        SmallStat(label: String(localized: "총 충전비", bundle: .app), value: summary.totalCost.map { f.money($0, currency: summary.currency) } ?? "—")
                    }
                    note("합계에는 전비를 낼 수 없는 기록도 들어\u{00A0}있습니다.")
                }

                if electric.trend.count >= 2 {
                    EfficiencyTrend(trend: electric.trend, electric: true, averageEfficiency: electric.averageEfficiency)
                }
            }
        }
        .confirmationDialog("전비를 초기화할까요?", isPresented: $confirmReset, titleVisibility: .visible) {
            Button("전비 초기화") { setResetPoint(electric.latestRecordId, on: true) }
        } message: {
            Text("지금까지의 충전 기록을 전비 계산에서 빼고 다시\u{00A0}셉니다.\n계속할까요?")
        }
        .alert("전비 초기화에 실패했습니다.", isPresented: Binding(presenting: $actionError)) {
            Button("확인") { actionError = nil }
        } message: {
            Text(actionError ?? "")
        }
    }

    private var emptyMessage: String {
        if electric.recordCount == 0 {
            return String(localized: "아직 충전 기록이\u{00A0}없습니다.\n두 번째 완충부터 전비가\u{00A0}계산됩니다.", bundle: .app)
        }
        if electric.resetPointId != nil {
            return String(localized: "전비를 초기화했습니다.\n이후 완충한 충전부터 다시\u{00A0}계산합니다.", bundle: .app)
        }
        if electric.recordCount == 1 {
            return String(localized: "첫 충전 기록은 기준점이\u{00A0}됩니다.\n다음 충전 기록부터 전비를\u{00A0}계산합니다.", bundle: .app)
        }
        return String(localized: "아직 전비를 계산할 수 있는 구간이\u{00A0}없습니다.\n주행거리가 늘고 충전량이 적힌 완충 기록이 두 건 이어져야\u{00A0}계산됩니다.", bundle: .app)
    }

    private func note(_ key: LocalizedStringKey) -> some View {
        styledNote(Text(key))
    }

    private func note(verbatim text: String) -> some View {
        styledNote(Text(verbatim: text))
    }

    private func styledNote(_ text: Text) -> some View {
        text
            .type(.caption)
            .foregroundStyle(Odo.muted)
            .lineSpacing(3)
            .fixedSize(horizontal: false, vertical: true)
    }

    private func setResetPoint(_ recordId: String?, on: Bool) {
        guard let recordId else { return }
        pending = true
        Task {
            defer { pending = false }
            do throws(APIError) {
                _ = try await FuelAPI.update(vehicleId, recordId, .init(resetPoint: on))
                onChanged()
            } catch {
                actionError = error.displayMessage
            }
        }
    }
}

/// 구간 연비 추이. 마지막 막대만 진하게, 나머지 30%. 축은 최솟값 근처부터(변화를 보는 그림)
private struct EfficiencyTrend: View {
    let trend: [FuelTrendPoint]
    /// 전비(km/kWh)면 true
    var electric = false
    /// 히어로 숫자와 같은 평균(km/L). 점들의 단순 평균은 거리 가중이 아니라 값이 다름
    let averageEfficiency: Double?
    @Environment(\.formatter) private var f

    var body: some View {
        let convert: (Double) -> Double = { electric ? Units.fromKmPerKwh($0, f.units) : Units.fromKmPerLiter($0, f.units) }
        let values = trend.map { convert($0.efficiency) }
        let average = averageEfficiency.map(convert)
            ?? values.reduce(0, +) / Double(values.count)
        // 평균선이 그림 밖으로 나가지 않게 범위에 포함
        let top = (values + [average]).max() ?? 1
        let floor = ((values + [average]).min() ?? 0) * 0.9

        let plotHeight: CGFloat = 80
        VStack(alignment: .leading, spacing: 10) {
            Text(electric ? "최근 \(f.count(trend.count))회 구간 전비" : "최근 \(f.count(trend.count))회 구간 연비")
                .type(.caption)
                .foregroundStyle(Odo.muted)

            ZStack(alignment: .topLeading) {
                ColumnChart(
                    columns: trend.enumerated().map { index, point in
                        Column(
                            id: "\(index)-\(point.fueledAt)",
                            value: values[index],
                            tick: trend.count > 6 && (trend.count - 1 - index) % 2 == 1 ? nil : f.shortDate(point.fueledAt),
                            detail: "\(f.date(point.fueledAt)) · \(electric ? f.electricEfficiency(point.efficiency, digits: 2) : f.efficiency(point.efficiency, digits: 2))",
                            emphasized: index == trend.count - 1
                        )
                    },
                    floor: floor, ceiling: top, height: plotHeight, maxBarWidth: 40
                )
                // 오른쪽은 평균 이름표 자리
                .padding(.trailing, 64)

                // 평균선. 막대 뒤가 아니라 위로, 이름표는 막대 밖
                HStack(spacing: 6) {
                    Rectangle().fill(Odo.borderStrong).frame(height: 1)
                    Text("평균 \(f.number(average, digits: 1))")
                        .type(.unit)
                        .monospacedDigit()
                        .foregroundStyle(Odo.muted)
                        // 자리가 정해진 이름표라 글자 크기를 따라 키우지 않음
                        .dynamicTypeSize(...DynamicTypeSize.large)
                        .frame(width: 58, alignment: .leading)
                }
                .frame(height: 1)
                .offset(y: CGFloat((top - average) / max(top - floor, 0.01)) * plotHeight)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
            }
            .padding(.top, 20)

            Text(f.units == .lPer100km
                 ? (electric
                    ? String(localized: "세로축은 0부터가 아니라 최솟값 근처에서\u{00A0}시작합니다.\n이 단위는 숫자가 작을수록 전비가\u{00A0}좋습니다.", bundle: .app)
                    : String(localized: "세로축은 0부터가 아니라 최솟값 근처에서\u{00A0}시작합니다.\n이 단위는 숫자가 작을수록 연비가\u{00A0}좋습니다.", bundle: .app))
                 : String(localized: "세로축은 0부터가 아니라 최솟값 근처에서\u{00A0}시작합니다.", bundle: .app))
                .type(.unit)
                .foregroundStyle(Odo.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}
