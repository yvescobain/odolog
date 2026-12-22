import SwiftUI

/// 도장 견본. 왼쪽 위 조명을 받는 작은 구슬(웹 paint-chip.tsx 와 같은 층·숫자). 색 이름은 옆 글자가 말함
struct PaintChip: View {
    let name: String
    var size: CGFloat = 36

    /// spot 조명이 맺힌 점, bloom 번진 빛, lift 밝은 쪽, shade 돌아선 쪽, rim 아래 가장자리에 도는 빛
    private var light: (spot: Double, bloom: Double, lift: Double, shade: Double, rim: Double) {
        switch CarPaint.finish(name) {
        case .pearl: (0.9, 0.6, 0.6, 0.17, 0.7)
        // 금속 가루가 빛을 흩어 점은 약하고 넓게 번짐
        case .metallic: (0.38, 0.46, 0.26, 0.46, 0.34)
        // 젖은 듯한 투명 코팅. 작고 또렷한 점과 깊은 그늘
        case .gloss: (0.92, 0.2, 0.12, 0.48, 0.2)
        }
    }

    var body: some View {
        let base = CarPaint.swatch(name)
        let light = light
        Circle()
            .fill(RadialGradient(stops: [
                .init(color: base.mix(with: .white, by: light.lift), location: 0),
                .init(color: base, location: 0.38),
                .init(color: base.mix(with: .black, by: light.shade), location: 0.82),
            ], center: UnitPoint(x: 0.37, y: 0.28), startRadius: 0, endRadius: size * 0.957))
            .overlay {
                RadialGradient(stops: [
                    .init(color: .white.opacity(0), location: 0.56),
                    .init(color: .white.opacity(light.rim), location: 0.82),
                ], center: UnitPoint(x: 0.42, y: 0.38), startRadius: 0, endRadius: size * 0.849)
            }
            .overlay {
                // 펄만. 돌아선 쪽에 옅은 분홍·하늘빛
                if CarPaint.finish(name) == .pearl {
                    let pink = Color(red: 1, green: 206 / 255, blue: 220 / 255)
                    LinearGradient(stops: [
                        .init(color: pink.opacity(0), location: 0.4),
                        .init(color: pink.opacity(0.38), location: 0.62),
                        .init(color: Color(red: 178 / 255, green: 204 / 255, blue: 1).opacity(0.5), location: 1),
                    ], startPoint: UnitPoint(x: 0, y: 0.08), endPoint: UnitPoint(x: 1, y: 0.92))
                }
            }
            .overlay { glow([(light.bloom, 0), (0, 1)], width: 1.12, height: 0.96, x: 0.36, y: 0.25) }
            .overlay { glow([(light.spot, 0), (light.spot * 0.55, 0.45), (0, 1)], width: 0.4, height: 0.28, x: 0.35, y: 0.22) }
            .clipShape(Circle())
            .overlay { Circle().strokeBorder(Odo.borderStrong, lineWidth: 1) }
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }

    /// 타원으로 번지는 흰 빛. (밝기, 자리)
    private func glow(_ stops: [(Double, CGFloat)], width: CGFloat, height: CGFloat, x: CGFloat, y: CGFloat) -> some View {
        EllipticalGradient(
            stops: stops.map { .init(color: .white.opacity($0.0), location: $0.1) },
            center: .center, startRadiusFraction: 0, endRadiusFraction: 0.5
        )
        .frame(width: size * width, height: size * height)
        .position(x: size * x, y: size * y)
    }
}
