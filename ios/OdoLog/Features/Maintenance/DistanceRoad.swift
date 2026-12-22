import SwiftUI

/// 주행선. 지나온 길·지금·앞으로 만날 정비를 주행거리 자리에 세움(웹 DistanceRoad)
/// 조정·근거는 다음 정비 카드가 맡음
struct DistanceRoad<Heading: View>: View {
    let items: [RoadItem]
    let odometer: Int
    /// 제목 아래 한 줄. 길에 못 세운 수를 받음
    let note: (Int) -> String?
    /// 제목. 앞길의 길이("앞으로 5,000km")를 받음
    @ViewBuilder let heading: (String) -> Heading

    @Environment(\.formatter) private var f
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var width: CGFloat = 0

    /// 그림 속 글자의 상한. 더 크면 깃발이 길을 덮음. 같은 내용의 카드는 끝까지 커짐
    private static var maxType: DynamicTypeSize { .xxLarge }
    /// 길 아래 눈금·지금 값의 자리
    private static var base: CGFloat { 36 }
    private static var pole: CGFloat { 12 }

    var body: some View {
        let fonts = Fonts(min(typeSize, Self.maxType))
        let road = RoadLayout(
            items: items, odometer: Units.fromKm(Double(odometer), f.units), width: max(width, 1),
            labelWidth: { group in
                max(fonts.width(title(group), fonts.name), fonts.width(group[0].detail, fonts.detail)) + 12
            }
        )
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 4) {
                heading(String(localized: "앞으로 \(f.withUnit(f.number(road.range), f.units.distanceUnit))", bundle: .app))
                if let note = note(road.rest) {
                    Text(note)
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            drawing(road, lane: fonts.lane)
                .frame(maxWidth: .infinity, alignment: .leading)
                .frame(height: Self.pole + CGFloat(road.lanes) * fonts.lane + Self.base)
                .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
                .dynamicTypeSize(...Self.maxType)
                // 같은 내용을 다음 정비·다가오는 정비 카드가 글로 말함
                .accessibilityHidden(true)
        }
    }

    private func drawing(_ road: RoadLayout, lane: CGFloat) -> some View {
        ZStack(alignment: .bottomLeading) {
            Color.clear
            track(road)
            ForEach(road.flags) { flag in
                FlagView(flag: flag, title: title(flag.items), height: Self.pole + CGFloat(flag.lane + 1) * lane - 4)
                    .offset(x: flag.x, y: -Self.base)
            }
            now(road)
        }
        .opacity(width > 0 ? 1 : 0)
        // 정비를 적으면 깃발이 새 자리로. 폭을 처음 잴 때는 움직이지 않음
        .animation(Motion.draw, value: items.map { "\($0.id)\($0.remaining ?? 0)\($0.overdue)" })
    }

    /// 길과 눈금. 지나온 쪽은 굵게, 양 끝은 이어진다는 뜻으로 흐려짐
    private func track(_ road: RoadLayout) -> some View {
        ZStack(alignment: .topLeading) {
            Color.clear
            Rectangle().fill(Odo.borderStrong)
                .frame(width: max(0, width - road.now), height: 1)
                .offset(x: road.now)
            ForEach(road.ticks) { tick in
                Rectangle().fill(Odo.borderStrong)
                    .frame(width: 1, height: tick.major ? 10 : 6)
                    .offset(x: tick.x)
                // 지금 값과 겹치는 눈금 숫자는 뺌
                if tick.major, abs(tick.x - road.now) > 64, tick.x < width - 24 {
                    Text(f.number(tick.value))
                        .type(.axis)
                        .monospacedDigit()
                        .foregroundStyle(Odo.muted)
                        .fixedSize()
                        .frame(width: 0)
                        .offset(x: tick.x, y: 15)
                }
            }
            Rectangle().fill(Odo.strong)
                .frame(width: max(0, road.now - road.start), height: 3)
                .offset(x: road.start, y: -1)
        }
        .frame(height: Self.base)
        .mask {
            LinearGradient(
                stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.03),
                        .init(color: .black, location: 0.92), .init(color: .clear, location: 1)],
                startPoint: .leading, endPoint: .trailing
            )
            // 굵은 선의 윗변이 잘리지 않게
            .padding(.top, -2)
        }
    }

    /// 지금. 계기판 바늘
    private func now(_ road: RoadLayout) -> some View {
        ZStack(alignment: .top) {
            Capsule().fill(Odo.strong)
                .frame(width: 2, height: 18)
                .offset(y: -8)
            Text(f.distance(odometer))
                .type(.unit)
                .fontWeight(.semibold)
                .monospacedDigit()
                .foregroundStyle(Odo.strong)
                .fixedSize()
                .frame(width: 0)
                .offset(y: 13)
        }
        .frame(width: 0, height: Self.base, alignment: .top)
        .offset(x: road.now)
    }

    private func title(_ group: [RoadItem]) -> String {
        group.count <= 2 ? group.map(\.name).joined(separator: " · ") : "\(group[0].name) +\(group.count - 1)"
    }

    /// 배치 전에 글자 폭을 재는 글꼴. type(.caption)·type(.unit) 과 같은 단계
    private struct Fonts {
        let name: UIFont
        let detail: UIFont

        init(_ size: DynamicTypeSize) {
            let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(size))
            // 굵은 글자(지남) 폭으로. 모자란 것보다 남는 쪽
            name = .systemFont(ofSize: UIFont.preferredFont(forTextStyle: .footnote, compatibleWith: traits).pointSize, weight: .semibold)
            detail = UIFont.preferredFont(forTextStyle: .caption2, compatibleWith: traits)
        }

        var lane: CGFloat { name.lineHeight + detail.lineHeight + 10 }

        func width(_ text: String, _ font: UIFont) -> CGFloat {
            (text as NSString).size(withAttributes: [.font: font]).width
        }
    }
}

private struct FlagView: View {
    let flag: RoadLayout.Flag
    let title: String
    let height: CGFloat

    var body: some View {
        let item = flag.items[0]
        ZStack(alignment: .topLeading) {
            Rectangle()
                .fill(item.overdue ? Odo.strong : Odo.borderStrong)
                .frame(width: 1, height: height)
            VStack(alignment: .leading, spacing: 1) {
                Text(title)
                    .type(.caption)
                    .fontWeight(item.overdue ? .semibold : .regular)
                    .foregroundStyle(item.overdue ? Odo.strong : Odo.foreground)
                Text(item.detail)
                    .type(.unit)
                    .monospacedDigit()
                    .foregroundStyle(item.overdue ? Odo.strong : Odo.muted)
            }
            .lineLimit(1)
            .padding(.leading, 8)
            .frame(maxWidth: flag.maxWidth, alignment: .leading)
        }
        .frame(height: height, alignment: .topLeading)
        .overlay(alignment: .bottomLeading) { dot(item) }
    }

    /// 지남은 채운 점, 곧은 진한 고리, 여유는 옅은 고리
    private func dot(_ item: RoadItem) -> some View {
        Circle()
            .fill(item.overdue ? Odo.strong : Odo.background)
            .overlay { Circle().strokeBorder(item.overdue || item.dueSoon ? Odo.strong : Odo.faint, lineWidth: 2) }
            .frame(width: 10, height: 10)
            .offset(x: -4.5, y: 5.5)
    }
}

extension RoadItem {
    /// 권장 주기가 없는 종류는 알릴 시점이 없어 nil. 못 세운 수에도 넣지 않음
    init?(type: String, customTypeName: String?, overdue: Bool, dueSoon: Bool, km: Int?, days: Int?, _ f: Formatter) {
        guard overdue || km != nil || days != nil else { return nil }
        self.init(
            id: type + (customTypeName ?? ""),
            name: ServiceType.name(of: type, custom: customTypeName),
            remaining: km.map { Units.fromKm(Double($0), f.units) },
            overdue: overdue,
            dueSoon: dueSoon,
            // 자리가 곧 거리라 여유 있는 정비는 거리만, 지났거나 곧이면 날짜 기준까지
            detail: f.remaining(overdue: overdue, km: km, days: overdue || dueSoon ? days : nil)
        )
    }
}

/// 차량 상세 맨 위의 주행선
struct VehicleRoad: View {
    let services: [NextServiceResponse]
    let odometer: Int
    @Environment(\.formatter) private var f

    var body: some View {
        DistanceRoad(
            items: services.compactMap {
                RoadItem(type: $0.type, customTypeName: $0.customTypeName, overdue: $0.overdue, dueSoon: $0.dueSoon,
                         km: $0.remainingKm, days: $0.remainingDays, f)
            },
            odometer: odometer,
            note: { rest in
                if services.isEmpty { return String(localized: "정비를 적으면 다음 정비가 이 길 위에\u{00A0}섭니다.", bundle: .app) }
                return rest > 0 ? String(localized: "그 밖에 \(f.count(rest))건은 아래 다음 정비 시점에\u{00A0}있습니다.", bundle: .app) : nil
            }
        ) { range in
            Text(range)
                .type(.section)
                .foregroundStyle(Odo.strong)
        }
    }
}

/// 홈의 주행선. 차마다 한 줄, 급한 차부터 셋. 정비를 적은 차만(빈 안내는 다가오는 정비가 맡음)
struct GarageRoads: View {
    let vehicles: [HomeSummary.VehicleLine]
    @Environment(\.formatter) private var f

    private static let shown = 3

    /// 지남 → 곧 → 나머지. 같은 급함이면 받은 순서 그대로
    private var roads: [HomeSummary.VehicleLine] {
        let recorded = vehicles.filter { !($0.nextServices ?? []).isEmpty }
        return recorded.filter { $0.overdueServiceCount > 0 }
            + recorded.filter { $0.overdueServiceCount == 0 && $0.dueSoonServiceCount > 0 }
            + recorded.filter { $0.overdueServiceCount == 0 && $0.dueSoonServiceCount == 0 }
    }

    var body: some View {
        if !roads.isEmpty {
            VStack(alignment: .leading, spacing: 32) {
                ForEach(roads.prefix(Self.shown)) { line in road(line) }
                if roads.count > Self.shown {
                    Text("다른 차 \(f.count(roads.count - Self.shown))대의 길은 각 차량 화면에\u{00A0}있습니다.")
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                }
            }
        }
    }

    private func road(_ line: HomeSummary.VehicleLine) -> some View {
        DistanceRoad(
            items: (line.nextServices ?? []).compactMap {
                RoadItem(type: $0.type, customTypeName: $0.customTypeName, overdue: $0.overdue, dueSoon: $0.dueSoon,
                         km: $0.remainingKm, days: $0.remainingDays, f)
            },
            odometer: line.odometer,
            // 같은 차종 두 대를 가르는 것은 번호판뿐
            note: { rest in
                rest > 0 ? "\(line.plateNumber) · \(String(localized: "그 밖에 \(f.count(rest))건", bundle: .app))" : line.plateNumber
            }
        ) { range in
            NavigationLink(value: VehicleRoute(id: line.id)) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("\(line.manufacturer) \(line.modelName)".unbroken)
                        .type(.section)
                        .foregroundStyle(Odo.strong)
                        .multilineTextAlignment(.leading)
                    Image(systemName: "chevron.right")
                        .font(.footnote)
                        .foregroundStyle(Odo.faint)
                    Spacer(minLength: 8)
                    Text(range)
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                }
                .contentShape(.rect)
            }
            .buttonStyle(.row)
        }
    }
}
