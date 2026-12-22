import SwiftUI

/// 차 색 빛의 배치. 웹 shared/lib/paint.ts 의 LIGHTS·PLACEMENTS 와 같은 값(1rem = 16pt)
/// 오른쪽 위에서 비스듬히. 머리말 글자는 왼쪽이라 진한 곳과 겹치지 않음
private enum PaintLayout {
    /// 상자 폭의 % 와 상한(rem) 중 0 에 가까운 쪽
    struct Span {
        let percent, rem: CGFloat

        func value(_ width: CGFloat, scale: CGFloat = 1, zoom: CGFloat) -> CGFloat {
            let relative = percent * scale * width / 100, limit = rem * scale * zoom * 16
            return percent < 0 ? max(relative, limit) : min(relative, limit)
        }
    }

    struct Light {
        let tone: CarPaint.Tone
        let x: Span, y: CGFloat
        let rx, ry: Span
        let alpha: Double
    }

    struct Placement {
        let x: Span
        let scale: CGFloat
        let strength: Double
    }

    static let lights = [
        Light(tone: .deep, x: Span(percent: -12, rem: -12), y: -12, rx: Span(percent: 90, rem: 62), ry: Span(percent: 110, rem: 38), alpha: 0.42),
        Light(tone: .core, x: Span(percent: 22, rem: 16), y: -8, rx: Span(percent: 85, rem: 46), ry: Span(percent: 95, rem: 33), alpha: 0.9),
        Light(tone: .glint, x: Span(percent: 40, rem: 34), y: -5, rx: Span(percent: 62, rem: 30), ry: Span(percent: 56, rem: 19), alpha: 0.9),
    ]

    /// 첫 차가 주광, 나머지는 작고 옅게 뒤에서
    static func placements(_ count: Int) -> [Placement] {
        switch count {
        case 2: return [
            Placement(x: Span(percent: 6, rem: 5), scale: 0.9, strength: 0.85),
            Placement(x: Span(percent: -44, rem: -36), scale: 0.8, strength: 0.6),
        ]
        case 3: return [
            Placement(x: Span(percent: 8, rem: 8), scale: 0.85, strength: 0.8),
            Placement(x: Span(percent: -28, rem: -22), scale: 0.7, strength: 0.6),
            Placement(x: Span(percent: -62, rem: -50), scale: 0.7, strength: 0.6),
        ]
        default: return [Placement(x: Span(percent: 0, rem: 0), scale: 1, strength: 1)]
        }
    }

    /// 양 끝이 평평한 곡선이라 테두리가 보이지 않음
    static func stops(_ color: Color, alpha: Double) -> [Gradient.Stop] {
        (0...10).map { step in
            let t = Double(step) / 10
            return Gradient.Stop(color: color.opacity(alpha * pow(1 - t * t, 2)), location: t)
        }
    }
}

/// 빛만. 놓이는 상자를 채움. 색이 없어도 자리는 둠(고르는 순간 켜지고 바뀌는 것이 이어져 보이게)
private struct PaintLight: View {
    let names: [String]
    var zoom: CGFloat = 1

    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let slots: [String?] = names.isEmpty ? [nil] : names
        let placements = PaintLayout.placements(slots.count)
        GeometryReader { geometry in
            ZStack {
                ForEach(slots.indices, id: \.self) { index in
                    car(slots[index], placements[index], width: geometry.size.width)
                        // 한 대의 세 겹을 먼저 합친 뒤 묶음째 세기를 곱함
                        .compositingGroup()
                        .opacity(CarPaint.level(slots[index], scheme) * placements[index].strength * (reduceTransparency ? 0.35 : 1))
                }
            }
        }
        .animation(Motion.apple(0.7), value: names)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func car(_ name: String?, _ placement: PaintLayout.Placement, width: CGFloat) -> some View {
        ZStack {
            ForEach(PaintLayout.lights.indices, id: \.self) { index in
                let light = PaintLayout.lights[index]
                EllipticalGradient(
                    stops: PaintLayout.stops(CarPaint.light(name, light.tone), alpha: light.alpha),
                    center: .center, startRadiusFraction: 0, endRadiusFraction: 0.5
                )
                .frame(
                    width: 2 * light.rx.value(width, scale: placement.scale, zoom: zoom),
                    height: 2 * light.ry.value(width, scale: placement.scale, zoom: zoom)
                )
                .position(
                    x: width / 2 + light.x.value(width, zoom: zoom) + placement.x.value(width, zoom: zoom),
                    y: light.y * 16 * zoom
                )
            }
        }
    }
}

/// 화면 위쪽에 번지는 차 색 빛. Screen 의 스크롤 내용 뒤에 깔림
/// 내려 읽으면 내용보다 천천히 올라가며 옅어짐(웹 paint-depth). 동작 줄이기면 내용과 함께
struct PaintGlow: View {
    let names: [String]

    /// 내용 맨 위에서 화면 맨 위까지(상태 막대 + 내비게이션 바)
    private static let barHeight: CGFloat = 110

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let moves = !reduceMotion
        let rest = Self.barHeight
        PaintLight(names: names)
            .frame(height: 480)
            .visualEffect { content, geometry in
                let scrolled = max(0, -geometry.frame(in: .scrollView).minY - rest)
                let progress = moves ? min(1, scrolled / 640) : 0
                return content
                    .offset(y: 128 * progress)
                    .opacity(1 - 0.8 * progress)
            }
            .offset(y: -Self.barHeight)
    }
}

/// 고르는 자리의 미리보기. 화면 위쪽을 줄인 같은 빛
struct PaintPreview: View {
    let name: String?

    var body: some View {
        PaintLight(names: CarPaint.shown([name]), zoom: 0.36)
    }
}

/// 도장 견본. 왼쪽 위에서 빛을 받고 아래가 돌아선 작은 곡면
struct PaintChip: View {
    let name: String
    var size: CGFloat = 36

    var body: some View {
        let base = CarPaint.swatch(name)
        Circle()
            .fill(base)
            .overlay {
                Circle().fill(RadialGradient(
                    stops: [.init(color: .clear, location: 0.4), .init(color: base.mix(with: .black, by: 0.32), location: 1)],
                    center: UnitPoint(x: 0.4, y: 0.3), startRadius: 0, endRadius: size * 0.92
                ))
            }
            .overlay {
                Circle().fill(RadialGradient(
                    colors: [base.mix(with: .white, by: 0.6), base.mix(with: .white, by: 0.6).opacity(0)],
                    center: UnitPoint(x: 0.34, y: 0.24), startRadius: 0, endRadius: size * 0.46
                ))
            }
            .overlay { Circle().strokeBorder(Odo.borderStrong, lineWidth: 1) }
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}
