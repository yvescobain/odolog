import SwiftUI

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
