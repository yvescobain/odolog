import SwiftUI

/// 차 색 견본. 단색 원(웹 paint-chip.tsx). 검정에 가까우면 테두리를 더 밝게 — 다크 바닥에서 색 없음의 빈 고리로 보이지 않게. 색 이름은 옆 글자가 말함
struct PaintChip: View {
    let name: String
    var size: CGFloat = 36

    var body: some View {
        Circle()
            .fill(CarPaint.swatch(name))
            .overlay { Circle().strokeBorder(CarPaint.isNearBlack(name) ? Odo.faint : Odo.borderStrong, lineWidth: 1) }
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}
