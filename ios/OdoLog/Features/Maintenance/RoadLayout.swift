import CoreGraphics

/// 길 위에 설 정비 하나. 거리는 화면 단위(km·마일)
nonisolated struct RoadItem: Identifiable {
    let id: String
    let name: String
    /// 다음 정비까지 남은 거리. 지났으면 음수, 주행거리 기준이 없으면 nil
    let remaining: Double?
    let overdue: Bool
    let dueSoon: Bool
    let detail: String
}

/// 주행선의 배치. 웹 roadLayout.ts 의 사본(상수가 같은지 roadLayout.test.ts 가 대조)
/// 지나온 길과 앞길은 같은 축척. 깃발의 간격이 곧 거리
nonisolated struct RoadLayout {
    struct Flag: Identifiable {
        /// 같은 자리에 선 정비들. 첫 것이 대표
        let items: [RoadItem]
        let x: CGFloat
        /// 깃대 높이의 층. 0 이 길에 가장 가까움
        let lane: Int
        let maxWidth: CGFloat
        var id: String { items[0].id }
    }

    struct Tick: Identifiable {
        let value: Double
        let x: CGFloat
        let major: Bool
        var id: Double { value }
    }

    /// 지나온 길이 차지하는 몫
    static let behind = 0.22
    /// 이보다 먼 정비까지 담으면 가까운 정비들이 한 점에 뭉침
    static let far = 40_000.0
    static let minRange = 5_000.0

    let now: CGFloat
    /// 길이 시작하는 자리. 새 차는 0km 부터
    let start: CGFloat
    let range: Double
    let flags: [Flag]
    let ticks: [Tick]
    /// 길 위에 못 세운 수(너무 멀거나 날짜 기준만 있는 것)
    let rest: Int

    var lanes: Int { (flags.map(\.lane).max() ?? -1) + 1 }

    init(items: [RoadItem], odometer: Double, width: CGFloat, labelWidth: ([RoadItem]) -> CGFloat) {
        // 날짜로 지난 것은 주행거리가 남았어도 이미 할 때. 지금 자리에
        let placed = items
            .filter { $0.remaining != nil || $0.overdue }
            .map { item in
                (item: item, at: item.overdue ? min(item.remaining ?? 0, 0) : max(item.remaining ?? 0, 0))
            }
            .enumerated()
            // Swift 의 정렬은 같은 값의 순서를 약속하지 않음
            .sorted { ($0.element.at, $0.offset) < ($1.element.at, $1.offset) }
            .map(\.element)

        var groups: [(at: Double, items: [RoadItem])] = []
        for (item, at) in placed {
            if let last = groups.last, last.at.rounded() == at.rounded() {
                groups[groups.count - 1].items.append(item)
            } else {
                groups.append((at, [item]))
            }
        }

        let narrow = width < 480
        let limit = narrow ? 3 : 5
        let near = groups.filter { $0.at <= Self.far }
        // 지난 것이 많아도 앞길에 하나는 남김. 가까운 것이 없으면 가장 이른 하나라도
        let shown = near.isEmpty
            ? Array(groups.prefix(1))
            : Array((near.filter { $0.at < 0 }.prefix(limit - 1) + near.filter { $0.at >= 0 }).prefix(limit))
        let range = Self.step(max(Self.minRange, shown.last?.at ?? 0), [1, 2, 3, 4, 5, 6, 8])

        // 맨 끝 깃발의 글자 자리를 남긴 폭
        let plot = width - min(150, width * 0.36)
        let now = plot * Self.behind
        let scale = (plot - now) / range
        func x(_ distance: Double) -> CGFloat { now + distance * scale }

        // 오른쪽부터 층을 정함. 내 글자 밑을 지나는 깃대가 있으면 그보다 한 층 위로
        var flags: [Flag] = []
        for group in shown.reversed() {
            // 축척 밖으로 오래 지난 것은 왼쪽 끝에
            let position = max(x(group.at), 1)
            let maxWidth = width - position
            let end = position + min(labelWidth(group.items), maxWidth)
            let crossed = flags.filter { $0.x < end + 8 }.map(\.lane).max()
            flags.insert(Flag(items: group.items, x: position, lane: crossed.map { $0 + 1 } ?? 0, maxWidth: maxWidth), at: 0)
        }

        // 눈금은 실제 계기판 값. 큰 눈금 하나에 작은 눈금 다섯
        let minor = Self.step(range / (narrow ? 2 : 4), [1, 2, 5]) / 5
        var ticks: [Tick] = []
        var index = max(0, Int(((odometer - now / scale) / minor).rounded(.up)))
        while x(Double(index) * minor - odometer) <= width {
            let value = Double(index) * minor
            ticks.append(Tick(value: value, x: x(value - odometer), major: index % 5 == 0))
            index += 1
        }

        self.now = now
        self.start = max(0, x(-odometer))
        self.range = range
        self.flags = flags
        self.ticks = ticks
        self.rest = items.count - shown.reduce(0) { $0 + $1.items.count }
    }

    /// 떨어지는 수로 올림. steps × 10ⁿ
    private static func step(_ value: Double, _ steps: [Double]) -> Double {
        var magnitude = 1.0
        while magnitude * 10 <= value { magnitude *= 10 }
        return magnitude * (steps.first { value / magnitude <= $0 } ?? 10)
    }
}
