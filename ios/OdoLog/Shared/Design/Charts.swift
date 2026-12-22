import SwiftUI

/// 축 최댓값을 1·2·3·4·5·6·8 × 10ⁿ 으로 올림(웹 niceMax). 가운데 눈금도 떨어지는 수
func niceMax(_ value: Double) -> Double {
    guard value > 0 else { return 1 }
    let magnitude = pow(10, floor(log10(value)))
    let normalized = value / magnitude
    let step = [1.0, 2, 3, 4, 5, 6, 8, 10].first { normalized <= $0 } ?? 10
    return step * magnitude
}

/// 세로 막대 차트 한 칸의 값
struct Column: Identifiable {
    let id: String
    let value: Double
    /// 가로축 글자. nil 이면 그 칸은 비움
    let tick: String?
    /// 누르면 뜨는 말풍선이자 낭독기가 읽는 이름
    let detail: String
    var emphasized = true
}

/// 막대 차트(DESIGN 8). 계열 하나, 범례 없음, 막대 폭 ≤ 20, 위 끝만 4px 둥글게, 1px 실선 눈금
/// 누르거나 끌면 그 칸의 값이 말풍선으로(웹의 호버 대신)
struct ColumnChart<Overlay: View>: View {
    let columns: [Column]
    /// 축의 바닥·꼭대기 값
    let floor: Double
    let ceiling: Double
    var height: CGFloat = 160
    var maxBarWidth: CGFloat = 20
    /// 값을 직접 적는 칸(최고값 하나)
    var labeledIndex: Int?
    var label: String?
    @ViewBuilder var overlay: (_ plotHeight: CGFloat) -> Overlay

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var grown = false
    @State private var selected: Int?

    var body: some View {
        VStack(spacing: 6) {
            GeometryReader { proxy in
                let slot = proxy.size.width / CGFloat(max(columns.count, 1))
                ZStack(alignment: .bottomLeading) {
                    overlay(proxy.size.height)
                    HStack(alignment: .bottom, spacing: 0) {
                        ForEach(Array(columns.enumerated()), id: \.element.id) { index, column in
                            bar(column, index: index, plotHeight: proxy.size.height)
                                .frame(width: slot)
                        }
                    }
                    if let selected, columns.indices.contains(selected) {
                        bubble(columns[selected].detail)
                            .position(
                                x: min(max(slot * (CGFloat(selected) + 0.5), 70), proxy.size.width - 70),
                                y: -18
                            )
                    }
                }
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 0)
                        .onChanged { drag in
                            let index = Int(drag.location.x / slot)
                            let next = min(max(index, 0), columns.count - 1)
                            if next != selected { selected = next }
                        }
                        .onEnded { _ in
                            selected = nil
                        }
                )
            }
            .frame(height: height)
            .sensoryFeedback(.selection, trigger: selected) { _, new in new != nil }

            HStack(spacing: 0) {
                ForEach(columns) { column in
                    // 칸보다 긴 날짜는 빈 옆 칸으로 넘침. 칸에 가두면 "10…" 으로 잘림
                    Text(verbatim: " ")
                        .type(.axis)
                        .frame(maxWidth: .infinity)
                        .overlay {
                            Text(column.tick ?? " ")
                                .type(.axis)
                                .monospacedDigit()
                                .foregroundStyle(Odo.muted)
                                .fixedSize()
                        }
                }
            }
            .accessibilityHidden(true)
        }
        .onAppear {
            withAnimation(reduceMotion ? nil : Motion.draw) { grown = true }
        }
        .accessibilityElement(children: .contain)
    }

    private func bar(_ column: Column, index: Int, plotHeight: CGFloat) -> some View {
        let span = max(ceiling - floor, .leastNonzeroMagnitude)
        let ratio = min(max((column.value - floor) / span, 0), 1)
        let barHeight = column.value > floor ? max(CGFloat(ratio) * plotHeight, 3) : 0
        return VStack(spacing: 0) {
            Spacer(minLength: 0)
            UnevenRoundedRectangle(topLeadingRadius: Radius.bar, topTrailingRadius: Radius.bar, style: .continuous)
                .fill(column.emphasized ? Odo.primary : Odo.primary.opacity(0.3))
                .frame(maxWidth: maxBarWidth)
                .frame(height: grown ? barHeight : 0)
                .opacity(selected == nil || selected == index ? 1 : 0.5)
                .padding(.horizontal, 1)
                // 값 이름표는 막대 위에 겹쳐 그림. 자리를 차지하면 꼭대기에 닿는 막대가 바닥 아래로 밀림
                .overlay(alignment: .top) {
                    if index == labeledIndex, let label, selected == nil {
                        Text(label)
                            .type(.axis)
                            .fontWeight(.medium)
                            .monospacedDigit()
                            .foregroundStyle(Odo.muted)
                            .fixedSize()
                            .padding(.bottom, 4)
                            // 높이 0 틀의 바닥에 맞춰 막대 꼭대기 위로 올라감
                            .frame(height: 0, alignment: .bottom)
                            .opacity(grown ? 1 : 0)
                    }
                }
        }
        .accessibilityElement()
        .accessibilityLabel(Text(column.detail))
    }

    private func bubble(_ text: String) -> some View {
        Text(text)
            .type(.unit)
            .monospacedDigit()
            .foregroundStyle(Odo.strong)
            .lineLimit(1)
            .fixedSize()
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            .background(Odo.background, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(Odo.border, lineWidth: 1))
            .allowsHitTesting(false)
    }
}

/// 가로 비율 막대. 옅은 트랙 위 끝 위치만으로 비율(웹 정비 종류별)
struct RatioBar: View {
    let ratio: Double
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var grown = false

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(Odo.sunken)
                Capsule()
                    .fill(Odo.primary)
                    .frame(width: grown ? proxy.size.width * min(max(ratio, 0), 1) : 0)
            }
        }
        .frame(height: 8)
        .onAppear {
            withAnimation(reduceMotion ? nil : Motion.draw) { grown = true }
        }
        .accessibilityHidden(true)
    }
}

/// 눈금 한 줄. 왼쪽 숫자 + 1px 선
struct GridLine: View {
    let label: String
    var labelWidth: CGFloat = 40
    var strong = false

    var body: some View {
        HStack(spacing: 8) {
            Text(label)
                .type(.axis)
                .monospacedDigit()
                .foregroundStyle(Odo.muted)
                .frame(width: labelWidth, alignment: .trailing)
            Rectangle()
                .fill(strong ? Odo.borderStrong : Odo.border)
                .frame(height: 1)
        }
        .accessibilityHidden(true)
    }
}

extension ColumnChart where Overlay == EmptyView {
    init(columns: [Column], floor: Double, ceiling: Double, height: CGFloat = 160, maxBarWidth: CGFloat = 20,
         labeledIndex: Int? = nil, label: String? = nil) {
        self.init(columns: columns, floor: floor, ceiling: ceiling, height: height, maxBarWidth: maxBarWidth,
                  labeledIndex: labeledIndex, label: label, overlay: { _ in EmptyView() })
    }
}
