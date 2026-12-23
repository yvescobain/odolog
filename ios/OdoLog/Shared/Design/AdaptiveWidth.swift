import SwiftUI

/// 넓은 화면(펼친 iPhone Duo 등) 배치. 기기 종류·방향이 아니라 지금 쓸 수 있는 폭으로 정함
enum WideLayout {
    /// 두 열로 나누는 폭. 한 열이 보통 폰 폭쯤 되는 지점
    static let twoColumns: CGFloat = 720
    /// 한 열짜리 화면(목록·폼)의 최대 폭. 이름표와 값이 양 끝으로 벌어지지 않게
    static let readable: CGFloat = 640
    /// 로그인처럼 칸이 몇 개뿐인 화면
    static let narrow: CGFloat = 480
}

extension EnvironmentValues {
    /// 두 열로 놓을 만큼 넓은지. Screen 이 재서 넣음
    @Entry var isWide = false
}

/// 넓으면 좌우 두 열, 아니면 leading 다음 trailing 으로 한 열
/// if 로 가르지 않고 배치만 바꿈. 접고 펼 때 안쪽 상태(고른 막대·펼친 줄)가 남게
struct AdaptiveColumns<Leading: View, Trailing: View>: View {
    var spacing: CGFloat = 32
    @ViewBuilder var leading: Leading
    @ViewBuilder var trailing: Trailing

    @Environment(\.isWide) private var isWide

    var body: some View {
        let layout = isWide
            ? AnyLayout(HStackLayout(alignment: .top, spacing: 24))
            : AnyLayout(VStackLayout(alignment: .leading, spacing: spacing))
        layout {
            VStack(alignment: .leading, spacing: spacing) { leading }
                .frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .leading, spacing: spacing) { trailing }
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

extension View {
    /// 폭을 제한하고 가운데로
    func readableWidth(_ width: CGFloat = WideLayout.readable) -> some View {
        frame(maxWidth: width).frame(maxWidth: .infinity)
    }

    /// 시스템 List·Form 의 폭 제한. 스크롤 영역은 그대로 두고 안쪽 여백만 늘림
    func readableListWidth() -> some View {
        modifier(ReadableListWidth())
    }
}

private struct ReadableListWidth: ViewModifier {
    /// 안전 영역을 뺀 폭과 양쪽 안전 영역. 세로 탭 바가 한쪽에만 있어 좌우가 다름(iPhone Duo)
    nonisolated private struct Space: Equatable {
        var width: CGFloat = 0
        var leading: CGFloat = 0
        var trailing: CGFloat = 0
    }

    @State private var space = Space()

    /// 넓을 때만 늘림. 살짝 넓은 시트에서도 시스템 기본(20)보다 좁아지지 않게
    private var margin: CGFloat? {
        space.width > WideLayout.readable ? max(20, (space.width - WideLayout.readable) / 2) : nil
    }

    func body(content: Content) -> some View {
        // 이 여백은 안전 영역에 더해지지 않고 화면 끝부터 잼
        content
            .contentMargins(.leading, margin.map { space.leading + $0 }, for: .scrollContent)
            .contentMargins(.trailing, margin.map { space.trailing + $0 }, for: .scrollContent)
            .onGeometryChange(for: Space.self) {
                Space(width: $0.size.width, leading: $0.safeAreaInsets.leading, trailing: $0.safeAreaInsets.trailing)
            } action: { space = $0 }
    }
}
