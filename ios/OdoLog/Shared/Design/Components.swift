import SwiftUI

// MARK: - 카드

/// 콘텐츠 면. 흐림 없는 반투명 + 1px 괘선 + 위 테두리 빛(DESIGN 5). 바깥 그림자 없음
struct Card<Content: View>: View {
    var title: LocalizedStringKey?
    var description: LocalizedStringKey?
    var padding: CGFloat = 20
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            if title != nil || description != nil {
                VStack(alignment: .leading, spacing: 6) {
                    if let title {
                        Text(title)
                            .type(.section)
                            .foregroundStyle(Odo.strong)
                            .accessibilityAddTraits(.isHeader)
                    }
                    if let description {
                        Text(description)
                            .type(.caption)
                            .foregroundStyle(Odo.muted)
                    }
                }
            }
            content
        }
        .padding(padding)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardSurface()
    }
}

extension View {
    /// 카드 재질만. 행 목록처럼 안쪽 여백을 따로 정할 때
    func cardSurface(radius: CGFloat = Radius.card) -> some View {
        modifier(CardSurface(radius: radius))
    }
}

private struct CardSurface: ViewModifier {
    let radius: CGFloat

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        content
            .background(Odo.card, in: shape)
            .overlay {
                shape.strokeBorder(Odo.border, lineWidth: 1)
            }
            .overlay {
                // 위 테두리의 1px 빛(웹 shadow-glass). 아래로 금방 사라짐
                shape.strokeBorder(
                    LinearGradient(colors: [Odo.glassHighlight, .clear], startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.06)),
                    lineWidth: 1
                )
                .allowsHitTesting(false)
            }
    }
}

/// 1px 괘선
struct Hairline: View {
    var body: some View {
        Rectangle()
            .fill(Odo.border)
            .frame(height: 1)
            .accessibilityHidden(true)
    }
}

/// 괘선으로 나눈 행 목록(카드 안). 마지막 행 뒤에는 선 없음
struct RowList<Data: RandomAccessCollection, Row: View>: View where Data.Element: Identifiable {
    let data: Data
    @ViewBuilder let row: (Data.Element) -> Row

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(data.enumerated()), id: \.element.id) { index, item in
                if index > 0 { Hairline() }
                row(item)
                    .padding(.vertical, 14)
            }
        }
    }
}

// MARK: - 화면 머리말

/// 앱 화면 한 장. 눈썹·제목·설명·동작 + 그어지는 기준선(웹 Page)
/// 머리말이 스크롤로 사라지면 내비게이션 바에 제목이 나타남(iOS)
struct Screen<Content: View, Action: View>: View {
    var eyebrow: String?
    let title: String
    var description: String?
    /// 넓은 화면에서 두 열을 쓰는 화면. 아니면 읽기 좋은 폭으로 제한
    var usesColumns = false
    @ViewBuilder var action: Action
    @ViewBuilder var content: Content

    @State private var showsBarTitle = false
    @State private var width: CGFloat = 0
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {
                PageHeader(eyebrow: eyebrow, title: title, description: description) { action }
                content
            }
            .padding(.horizontal, 20)
            .padding(.top, 8)
            .padding(.bottom, 40)
            .frame(maxWidth: usesColumns ? .infinity : WideLayout.readable)
            .frame(maxWidth: .infinity)
        }
        // 아주 큰 글자는 넓어도 한 열
        .environment(\.isWide, usesColumns && width >= WideLayout.twoColumns && !typeSize.isAccessibilitySize)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
        .background(Odo.background)
        .defaultScrollAnchor(DebugLaunch.startAnchor)
        .onScrollGeometryChange(for: Bool.self) { geometry in
            geometry.contentOffset.y + geometry.contentInsets.top > 90
        } action: { _, passed in
            withAnimation(Motion.apple(0.2)) { showsBarTitle = passed }
        }
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .principal) {
                Text(title)
                    .font(.headline)
                    .foregroundStyle(Odo.strong)
                    .lineLimit(1)
                    .opacity(showsBarTitle ? 1 : 0)
            }
        }
    }
}

extension Screen where Action == EmptyView {
    init(eyebrow: String? = nil, title: String, description: String? = nil, usesColumns: Bool = false, @ViewBuilder content: () -> Content) {
        self.init(eyebrow: eyebrow, title: title, description: description, usesColumns: usesColumns, action: { EmptyView() }, content: content)
    }
}

struct PageHeader<Action: View>: View {
    var eyebrow: String?
    let title: String
    var description: String?
    @ViewBuilder var action: Action

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            // 제목이 한 줄로 버튼과 나란히 안 들어가면 버튼을 아래로. 안 그러면 제목이 단어 중간에서 갈림
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .bottom, spacing: 16) {
                    titleBlock.fixedSize(horizontal: true, vertical: false)
                    Spacer(minLength: 0)
                    action
                        .padding(.bottom, 4)
                }
                VStack(alignment: .leading, spacing: 16) {
                    titleBlock
                    action
                }
            }
            if let description {
                Text(description)
                    .type(.lede)
                    .foregroundStyle(Odo.muted)
                    .lineSpacing(4)
                    .fixedSize(horizontal: false, vertical: true)
            }
            DrawnRule()
        }
    }

    private var titleBlock: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let eyebrow {
                Eyebrow(eyebrow)
            }
            Text(title)
                .type(.title)
                .foregroundStyle(Odo.strong)
                .lineSpacing(-4)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
        }
    }
}

/// 머리말 아래 기준선. 화면당 하나뿐인 등장 연출(0.7s)
struct DrawnRule: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var drawn = false

    var body: some View {
        Hairline()
            .scaleEffect(x: drawn || reduceMotion ? 1 : 0, anchor: .leading)
            .onAppear {
                withAnimation(Motion.draw) { drawn = true }
            }
    }
}

/// 분류 한 줄. "지금 보는 것이 어디에 속하는가"
struct Eyebrow: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .type(.eyebrow)
            .textCase(.uppercase)
            .foregroundStyle(Odo.muted)
    }
}

/// 회색 원 아이콘(sunken). 묶음 이름·홈 목록 행·위젯이 같은 모양. 장식이라 낭독기에서 숨김
struct SymbolCircle: View {
    let symbol: String
    var size: CGFloat = 28

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.43, weight: .medium))
            .foregroundStyle(Odo.muted)
            .frame(width: size, height: size)
            .background(Odo.sunken, in: Circle())
            .accessibilityHidden(true)
    }
}

/// 차량 상세의 묶음 이름. 회색 원 아이콘 + 굵은 본문 + 한 줄 설명
struct GroupHeading: View {
    let symbol: String
    let title: LocalizedStringKey
    let hint: LocalizedStringKey

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            SymbolCircle(symbol: symbol)
                .padding(.top, 1)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .type(.body)
                    .fontWeight(.semibold)
                    .foregroundStyle(Odo.strong)
                    .accessibilityAddTraits(.isHeader)
                Text(hint)
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, 4)
    }
}

// MARK: - 숫자

/// 대표 숫자. 굵은 고정폭, 값이 바뀔 때만 굴러감(열 때는 그대로)
struct HeroNumber: View {
    let value: Double
    let text: String
    var unit: String?
    var size: CGFloat = 40

    @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// 직전 값. 굴러가는 시간을 변화 폭에 맞추려고
    @State private var previous: Double?

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text(text)
                .font(.system(size: size * scale, weight: .semibold))
                .monospacedDigit()
                .tracking(-0.02 * size)
                .foregroundStyle(Odo.strong)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
                .contentTransition(reduceMotion ? .identity : .numericText(value: value))
                .animation(reduceMotion ? nil : Motion.roll(from: previous ?? value, to: value), value: value)
            if let unit {
                Eyebrow(unit)
            }
        }
        .onAppear { previous = value }
        .onChange(of: value) { _, new in previous = new }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - 배지

/// 지남·곧. 색을 늘리지 않고 대비로(지남 = 테두리 + strong, 곧 = 기본 괘선 + 보조)
struct StatusBadge: View {
    let overdue: Bool
    let dueSoon: Bool
    var overdueText: String?
    var dueSoonText: String?

    var body: some View {
        if overdue {
            Tag(text: overdueText ?? String(localized: "지남", bundle: .app), emphasized: true)
        } else if dueSoon {
            Tag(text: dueSoonText ?? String(localized: "곧", bundle: .app))
        }
    }
}

// MARK: - 버튼

/// 누르면 96% 로 줄고 놓으면 탄성으로 돌아옴. 동작 줄이기면 투명도만
private struct PressEffect: ViewModifier {
    let pressed: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .scaleEffect(pressed && !reduceMotion ? 0.96 : 1)
            .opacity(pressed && reduceMotion ? 0.7 : 1)
            .animation(pressed ? Motion.press : Motion.spring, value: pressed)
    }
}

enum ButtonSize {
    case regular, small

    var height: CGFloat { self == .regular ? 44 : 34 }
    var padding: CGFloat { self == .regular ? 20 : 14 }
    var font: TypeStyle { self == .regular ? .body : .caption }
}

/// 채운 버튼. 한 화면에 하나만. 유리로 만들지 않음(글자 대비 고정)
struct PrimaryButtonStyle: ButtonStyle {
    var size: ButtonSize = .regular
    var fullWidth = false
    /// 되돌릴 수 없는 일(탈퇴)만 빨강
    var role: ButtonRole?
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .type(size.font)
            .fontWeight(.medium)
            // 못 누를 때는 통째로 흐리지 않고 면만 옅게. 흐리면 다크에서 회색 위 회색 글자
            .foregroundStyle(!isEnabled ? Odo.muted : role == .destructive ? .white : Odo.onPrimary)
            .padding(.horizontal, size.padding)
            .frame(minHeight: size.height)
            .frame(maxWidth: fullWidth ? .infinity : nil)
            .background(!isEnabled ? Odo.wash : role == .destructive ? Odo.destructiveFill : Odo.primary, in: Capsule())
            .modifier(PressEffect(pressed: configuration.isPressed))
            .contentShape(Capsule())
    }
}

/// 유리 버튼. 조작 층(DESIGN 5). 시스템 Liquid Glass
struct GlassButtonStyle: ButtonStyle {
    var size: ButtonSize = .regular
    var fullWidth = false
    var role: ButtonRole?
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .type(size.font)
            .fontWeight(.medium)
            .foregroundStyle(role == .destructive ? Odo.destructive : Odo.strong)
            .padding(.horizontal, size.padding)
            .frame(minHeight: size.height)
            .frame(maxWidth: fullWidth ? .infinity : nil)
            .contentShape(Capsule())
            // 누름 반응은 시스템 유리(interactive)가 함. PressEffect 를 겹치면 두 번 줄어듦
            .glassCapsule()
            .opacity(isEnabled ? 1 : 0.4)
    }
}

/// 테두리 없는 버튼. 누르는 동안만 옅은 면
struct GhostButtonStyle: ButtonStyle {
    var size: ButtonSize = .regular
    var role: ButtonRole?
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .type(size.font)
            .fontWeight(.medium)
            .foregroundStyle(role == .destructive ? Odo.destructive : Odo.foreground)
            .padding(.horizontal, size.padding)
            .frame(minHeight: size.height)
            .background(configuration.isPressed ? Odo.wash : .clear, in: Capsule())
            .opacity(isEnabled ? 1 : 0.4)
            .modifier(PressEffect(pressed: configuration.isPressed))
            .contentShape(Capsule())
    }
}

extension View {
    /// 폼의 제출 버튼 한 줄. 시스템 줄로 두면 빈 입력칸과 똑같이 보임
    func submitRow(role: ButtonRole? = nil) -> some View {
        buttonStyle(PrimaryButtonStyle(fullWidth: true, role: role))
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())
    }
}

extension ButtonStyle where Self == PrimaryButtonStyle {
    static var primary: PrimaryButtonStyle { PrimaryButtonStyle() }
    static func primary(_ size: ButtonSize = .regular, fullWidth: Bool = false) -> PrimaryButtonStyle {
        PrimaryButtonStyle(size: size, fullWidth: fullWidth)
    }
}

extension ButtonStyle where Self == GlassButtonStyle {
    static var glass: GlassButtonStyle { GlassButtonStyle() }
    static func glass(_ size: ButtonSize = .regular, fullWidth: Bool = false, role: ButtonRole? = nil) -> GlassButtonStyle {
        GlassButtonStyle(size: size, fullWidth: fullWidth, role: role)
    }
}

extension ButtonStyle where Self == GhostButtonStyle {
    static var ghost: GhostButtonStyle { GhostButtonStyle() }
    static func ghost(_ size: ButtonSize = .regular, role: ButtonRole? = nil) -> GhostButtonStyle {
        GhostButtonStyle(size: size, role: role)
    }
}

extension View {
    /// 유리 캡슐. 투명도 줄이기면 시스템이 불투명하게 바꿈
    func glassCapsule() -> some View {
        glassEffect(.regular.interactive(), in: Capsule())
    }
}

// MARK: - 상태

/// 화면 하나를 채우는 빈 상태·실패. 카드 안에서 가운데
struct EmptyState<Actions: View>: View {
    let symbol: String
    let title: String
    var message: String?
    /// 화면 전체가 빈 자리만. 숨김으로 했으면 그림 기호
    var companion: CompanionLook? = nil
    @ViewBuilder var actions: Actions

    var body: some View {
        VStack(spacing: 12) {
            if let companion, !companion.isHidden {
                Companion(mood: .awake, look: companion, size: 96)
                    .padding(.bottom, 6)
            } else {
                Image(systemName: symbol)
                    .font(.system(size: 22, weight: .light))
                    .foregroundStyle(Odo.faint)
                    .accessibilityHidden(true)
            }
            Text(title)
                .type(.section)
                .foregroundStyle(Odo.strong)
                .multilineTextAlignment(.center)
            if let message {
                Text(message)
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
            }
            actions
                .padding(.top, 8)
        }
        .padding(.vertical, 28)
        .frame(maxWidth: .infinity)
    }
}

extension EmptyState where Actions == EmptyView {
    init(symbol: String, title: String, message: String? = nil, companion: CompanionLook? = nil) {
        self.init(symbol: symbol, title: title, message: message, companion: companion, actions: { EmptyView() })
    }
}

/// 처음 읽는 동안의 자리. 깜빡이는 대신 숨 쉬듯(breathe 1.6s)
struct LoadingPlaceholder: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var dim = false

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            VStack(alignment: .leading, spacing: 10) {
                block(width: 70, height: 11)
                block(width: 220, height: 34)
                block(width: 260, height: 14)
            }
            block(height: 110)
            block(height: 220)
        }
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(Odo.background)
        .opacity(dim ? 0.5 : 1)
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.easeInOut(duration: 0.8).repeatForever(autoreverses: true)) { dim = true }
        }
        .accessibilityLabel(Text("불러오는 중"))
    }

    private func block(width: CGFloat? = nil, height: CGFloat) -> some View {
        RoundedRectangle(cornerRadius: Radius.field, style: .continuous)
            .fill(Odo.wash)
            .frame(width: width, height: height)
            .frame(maxWidth: width == nil ? .infinity : nil, alignment: .leading)
    }
}

/// 실패 안내 상자. 빨강은 실패에만
struct ErrorBox: View {
    let message: String

    var body: some View {
        Label(message, systemImage: "exclamationmark.circle")
            .type(.caption)
            .foregroundStyle(Odo.destructive)
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Odo.destructive.opacity(0.08), in: RoundedRectangle(cornerRadius: Radius.field, style: .continuous))
    }
}

/// 누를 수 있는 행. 누르는 동안 옅어짐(웹 hover:opacity-70)
struct RowButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(Rectangle())
            .opacity(configuration.isPressed ? 0.6 : 1)
            .animation(Motion.apple(0.2), value: configuration.isPressed)
    }
}

extension ButtonStyle where Self == RowButtonStyle {
    static var row: RowButtonStyle { RowButtonStyle() }
}

/// 통계 타일 격자. 1px 틈이 괘선이 됨(웹 gap-px)
struct StatGrid<Content: View>: View {
    var columns = 2
    @ViewBuilder var content: Content
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // 아주 큰 글자에서는 한 칸씩. 둘로 나누면 금액이 말줄임으로 잘림
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 1), count: typeSize.isAccessibilitySize ? 1 : columns), spacing: 1) {
            content
        }
        .background(Odo.border)
        .clipShape(RoundedRectangle(cornerRadius: Radius.inner, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Radius.inner, style: .continuous).strokeBorder(Odo.border, lineWidth: 1))
    }
}

/// 격자 한 칸. 눈썹 + 큰 숫자(굵은 고정폭) + 작은 단위 + 주석
struct StatTile: View {
    let label: String
    let value: String
    var unit: String?
    var note: String?
    var size: CGFloat = 28

    @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Eyebrow(label)
            HStack(alignment: .firstTextBaseline, spacing: 5) {
                Text(value)
                    .font(.system(size: size * scale, weight: .semibold))
                    .monospacedDigit()
                    .tracking(-0.02 * size)
                    .foregroundStyle(Odo.strong)
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
                if let unit {
                    Text(unit)
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                }
            }
            if let note {
                Text(note)
                    .type(.caption)
                    .monospacedDigit()
                    .foregroundStyle(Odo.muted)
                    // 유지비는 정비·주유·기타 세 줄
                    .lineLimit(3)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Odo.background)
        .accessibilityElement(children: .combine)
    }
}

/// 작은 통계 칸(카드 안). 연비 요약 격자
struct SmallStat: View {
    let label: String
    let value: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label)
                .type(.unit)
                .foregroundStyle(Odo.muted)
            Text(value)
                .type(.section)
                .monospacedDigit()
                .foregroundStyle(Odo.strong)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Odo.background)
        .accessibilityElement(children: .combine)
    }
}

/// 카드 머리. 제목·설명 + 오른쪽 동작 하나
struct CardHeader<Trailing: View>: View {
    let title: LocalizedStringKey
    var description: LocalizedStringKey?
    @ViewBuilder var trailing: Trailing

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 6) {
                Text(title)
                    .type(.section)
                    .foregroundStyle(Odo.strong)
                    .accessibilityAddTraits(.isHeader)
                if let description {
                    Text(description)
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            Spacer(minLength: 0)
            trailing
        }
    }
}

/// 평소엔 가로, 아주 큰 글자(손쉬운 사용)에서는 세로. 가로로 두면 숫자가 44, / 39 / 8 처럼 중간에서 갈림
struct AdaptiveStack<Content: View>: View {
    var alignment: VerticalAlignment = .center
    var spacing: CGFloat?
    @ViewBuilder var content: Content
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
            : AnyLayout(HStackLayout(alignment: alignment, spacing: spacing))
        layout { content }
            .frame(maxWidth: typeSize.isAccessibilitySize ? .infinity : nil, alignment: .leading)
    }
}

/// 작은 표식. 강조(테두리 + strong) 또는 보통(괘선 + 보조). 색을 늘리지 않음
struct Tag: View {
    let text: String
    var emphasized = false
    var symbol: String?

    var body: some View {
        HStack(spacing: 3) {
            if let symbol {
                Image(systemName: symbol).imageScale(.small)
            }
            Text(text)
        }
        .type(.unit)
        .fontWeight(emphasized ? .medium : .regular)
        .foregroundStyle(emphasized ? Odo.strong : Odo.foreground)
        .padding(.horizontal, 8)
        .padding(.vertical, 2)
        .overlay(Capsule().strokeBorder(emphasized ? Odo.strong.opacity(0.3) : Odo.borderStrong, lineWidth: 1))
        .fixedSize()
    }
}

/// 설정·입력 폼. 시스템 Form 의 동작은 그대로, 면과 바닥만 토큰으로
struct OdoForm<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        Form {
            Group { content }
                .listRowBackground(Odo.card)
        }
        .scrollContentBackground(.hidden)
        .background(Odo.background)
        .toggleStyle(OdoToggleStyle())
        .readableListWidth()
    }
}

/// 밀어서 지우는 긴 목록. 시스템 List 의 동작은 그대로, 면과 바닥만 토큰으로
struct OdoList<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        List {
            Group { content }
                .listRowBackground(Odo.card)
                .listRowSeparatorTint(Odo.border)
        }
        .scrollContentBackground(.hidden)
        .background(Odo.background)
        .readableListWidth()
    }
}

/// 계기판 바늘 마크(웹 GaugeMark). 반원 30% + 바늘
struct GaugeMark: View {
    var size: CGFloat = 32

    var body: some View {
        Canvas { context, canvas in
            let scale = canvas.width / 32
            var arc = Path()
            arc.addArc(center: CGPoint(x: 16 * scale, y: 20 * scale), radius: 8 * scale,
                       startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
            var needle = Path()
            needle.move(to: CGPoint(x: 16 * scale, y: 20 * scale))
            needle.addLine(to: CGPoint(x: 21 * scale, y: 13 * scale))
            let stroke = StrokeStyle(lineWidth: 2.5 * scale, lineCap: .round)
            context.stroke(arc, with: .color(Odo.strong.opacity(0.3)), style: stroke)
            context.stroke(needle, with: .color(Odo.strong), style: stroke)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// 입력칸. 값이 담기는 면(fill) + 1px 선, 반경 12. 글자 16pt 이상
struct FieldBox<Field: View>: View {
    let label: LocalizedStringKey
    @ViewBuilder var field: Field
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(label)
                .type(.caption)
                .fontWeight(.medium)
                .foregroundStyle(Odo.foreground)
            field
                .font(.body)
                .foregroundStyle(Odo.strong)
                .focused($focused)
                .padding(.horizontal, 14)
                .frame(minHeight: 48)
                .background(Odo.fill, in: RoundedRectangle(cornerRadius: Radius.field, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: Radius.field, style: .continuous)
                        .strokeBorder(focused ? Odo.borderStrong : Odo.input, lineWidth: 1)
                }
                .animation(Motion.apple(0.2), value: focused)
        }
    }
}
