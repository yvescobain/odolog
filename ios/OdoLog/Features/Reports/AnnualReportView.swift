import SwiftUI

/// 차 한 대의 한 해를 한 장으로(웹 AnnualReportPage). PDF 저장은 웹에만
struct AnnualReportView: View {
    let vehicle: VehicleResponse

    @Environment(\.formatter) private var f
    @State private var loader = Loader<AnnualReport>()
    /// nil 이면 올해(사용자 시간대)
    @State private var chosenYear: Int?

    private var thisYear: Int { Int(f.todayString.prefix(4)) ?? 2026 }
    private var year: Int { chosenYear ?? thisYear }

    var body: some View {
        LoadStateView(loader: loader, retry: load) { report in
            Screen(
                eyebrow: report.vehicle.plateNumber,
                // 해를 바꾸는 동안 앞 해를 그대로. 제목의 해는 받은 내용의 것이라 숫자와 어긋나지 않음
                title: String(localized: "\(String(report.year))년 차량 리포트", bundle: .app),
                description: "\(report.vehicle.manufacturer) \(report.vehicle.modelName)"
            ) {
                yearMenu(report)
            } content: {
                VStack(alignment: .leading, spacing: 20) {
                    // 받아 둔 해가 있는 채로 다른 해를 못 받은 경우
                    if let error = loader.error { ErrorBox(message: error.displayMessage) }
                    if report.recordCount == 0 {
                        Text("\(String(report.year))년에 적은 기록이\u{00A0}없습니다.")
                            .type(.body)
                            .foregroundStyle(Odo.muted)
                    }
                    ReportCostCard(report: report)
                    MonthlyCostCard(
                        monthly: report.monthly, currency: report.currency,
                        energy: GarageEnergy(powertrains: [report.vehicle.powertrain]),
                        title: "월별 유지비", showsTotal: false
                    )
                    services(report)
                    nextServices(report)
                }
            }
        }
        .task(id: year) { await load() }
        .refreshable { await load() }
    }

    private func load() async {
        let wanted = year
        await loader.load { try await ReportsAPI.annual(vehicle.id, year: wanted) }
    }

    private func yearMenu(_ report: AnnualReport) -> some View {
        Menu {
            Picker("연도", selection: Binding(get: { year }, set: { chosenYear = $0 })) {
                ForEach(report.years.contains(year) ? report.years : [thisYear, year], id: \.self) { option in
                    Text("\(String(option))년").tag(option)
                }
            }
        } label: {
            HStack(spacing: 6) {
                Text("\(String(year))년")
                Image(systemName: "chevron.up.chevron.down").imageScale(.small)
            }
        }
        .buttonStyle(.glass(.small))
        .accessibilityLabel(Text("연도"))
        .accessibilityValue(Text("\(String(year))년"))
    }

    private func services(_ report: AnnualReport) -> some View {
        Card(title: "정비 이력") {
            if report.services.isEmpty {
                Text("이 해에 적은 정비가\u{00A0}없습니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            } else {
                RowList(data: report.services) { service in
                    AdaptiveStack(alignment: .firstTextBaseline, spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(ServiceType.name(of: service.type, custom: service.customTypeName))
                                .type(.body)
                                .foregroundStyle(Odo.strong)
                            Text([f.date(service.date), service.odometer.map(f.distance)].compactMap { $0 }.joinedUnbroken())
                                .type(.caption)
                                .foregroundStyle(Odo.muted)
                        }
                        Spacer(minLength: 8)
                        // 모르는 금액은 0 과 구분
                        Text(service.cost.map { f.money($0, currency: service.currency) } ?? "—")
                            .type(.body)
                            .foregroundStyle(Odo.strong)
                    }
                    .monospacedDigit()
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    private func nextServices(_ report: AnnualReport) -> some View {
        // 지난 해의 리포트에서도 오늘 판정이라 날짜를 밝힘
        Card(title: "다음에 해야 할 정비", description: "\(f.date(report.today)) 기준입니다.") {
            if report.nextServices.isEmpty {
                Text("정비를 적으면 다음 시점을\u{00A0}계산합니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            } else {
                RowList(data: report.nextServices) { next in
                    AdaptiveStack(alignment: .firstTextBaseline, spacing: 12) {
                        HStack(spacing: 8) {
                            Text(next.name)
                                .type(.body)
                                .foregroundStyle(Odo.strong)
                            StatusBadge(overdue: next.overdue, dueSoon: next.dueSoon)
                        }
                        Spacer(minLength: 8)
                        Text(f.remaining(overdue: next.overdue, km: next.remainingKm, days: next.remainingDays))
                            .type(.caption)
                            .foregroundStyle(Odo.foreground)
                    }
                    .monospacedDigit()
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}

/// 합계와 구성, 거리와 거리당 비용
private struct ReportCostCard: View {
    let report: AnnualReport
    @Environment(\.formatter) private var f

    var body: some View {
        let total = f.moneyParts(report.totalCost, currency: report.currency)
        Card(title: "총 유지비") {
            HeroNumber(value: Double(report.totalCost), text: total.value, unit: total.unit, size: 36)
            // 말없이 빼지 않음
            if report.otherCurrencyCount > 0 {
                Text("통화가 \(report.currency) 가 아닌 기록 \(f.count(report.otherCurrencyCount))건은 금액 합계와 차트에서\u{00A0}뺐습니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            }
            StatGrid {
                SmallStat(label: GarageEnergy(powertrains: [report.vehicle.powertrain]).word, value: money(report.fuelCost))
                SmallStat(label: String(localized: "정비", bundle: .app), value: money(report.maintenanceCost))
                SmallStat(label: String(localized: "기타 지출", bundle: .app), value: money(report.expenseCost))
                SmallStat(label: String(localized: "\(f.units.distanceUnit)당 비용", bundle: .app),
                          value: report.distance?.costPerKm.map { f.costPerDistance($0, currency: report.currency) } ?? "—")
            }
            VStack(alignment: .leading, spacing: 6) {
                AdaptiveStack(alignment: .firstTextBaseline, spacing: 12) {
                    Text("주행 거리")
                        .type(.body)
                        .foregroundStyle(Odo.foreground)
                    Spacer(minLength: 8)
                    Text(report.distance.map { f.distance($0.km) } ?? "—")
                        .type(.section)
                        .foregroundStyle(Odo.strong)
                }
                // 전년도 기록부터 잴 수 있어 어디서 어디까지인지 밝힘
                Group {
                    if let distance = report.distance {
                        Text("\(f.date(distance.from).unbroken) 기록부터 \(f.date(distance.to).unbroken)\u{00A0}기록까지")
                    } else {
                        Text("주행거리 기록이 모자라거나 값이 줄어 계산할 수\u{00A0}없습니다.")
                    }
                }
                .type(.caption)
                .foregroundStyle(Odo.muted)
                .fixedSize(horizontal: false, vertical: true)
            }
            .monospacedDigit()
            .accessibilityElement(children: .combine)
        }
    }

    private func money(_ minor: Int) -> String { f.money(minor, currency: report.currency) }
}
