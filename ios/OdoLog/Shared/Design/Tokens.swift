import SwiftUI
import UIKit

/// 색 토큰. 웹 index.css 의 :root(라이트)·:root.dark(다크) 와 같은 값(docs/DESIGN.md 0~4)
/// 화면에는 색 값을 적지 않고 역할만 씀
enum Odo {
    // 바닥. 순색이 아님(카드와 구분)
    static let background = dynamic(UIColor(rgb: 0xF4F4F6), UIColor(rgb: 0x17171A))

    // 글자 4단계. 앞의 셋은 AA 이상, faint 는 placeholder·장식만
    static let strong = dynamic(.black.withAlphaComponent(0.88), .white.withAlphaComponent(0.96))
    static let foreground = dynamic(.black.withAlphaComponent(0.7), .white.withAlphaComponent(0.72))
    static let muted = dynamic(.black.withAlphaComponent(0.56), .white.withAlphaComponent(0.5))
    static let faint = dynamic(.black.withAlphaComponent(0.4), .white.withAlphaComponent(0.35))

    // 면 5종
    static let card = dynamic(.white.withAlphaComponent(0.72), .white.withAlphaComponent(0.05))
    static let cardPressed = dynamic(.white.withAlphaComponent(0.96), .white.withAlphaComponent(0.075))
    static let fill = dynamic(.white.withAlphaComponent(0.86), .white.withAlphaComponent(0.06))
    static let wash = dynamic(.black.withAlphaComponent(0.045), .white.withAlphaComponent(0.07))
    static let sunken = dynamic(.black.withAlphaComponent(0.025), .white.withAlphaComponent(0.03))

    // 선 2단계. 그림자는 쓰지 않음
    static let border = dynamic(.black.withAlphaComponent(0.08), .white.withAlphaComponent(0.08))
    static let borderStrong = dynamic(.black.withAlphaComponent(0.14), .white.withAlphaComponent(0.14))
    static let input = dynamic(.black.withAlphaComponent(0.1), .white.withAlphaComponent(0.1))

    // 강조는 흰색(다크)·검정(라이트) 하나. 빨강은 "실패" 전용
    static let primary = dynamic(.black.withAlphaComponent(0.9), .white.withAlphaComponent(0.94))
    static let onPrimary = dynamic(.white, .black)
    static let secondary = dynamic(.black.withAlphaComponent(0.06), .white.withAlphaComponent(0.06))
    static let destructive = dynamic(UIColor(rgb: 0xC7362F), UIColor(rgb: 0xFF6F63))

    // 유리 위 테두리의 1px 빛. 카드도 같은 빛을 받음
    static let glassHighlight = dynamic(.white.withAlphaComponent(0.9), .white.withAlphaComponent(0.12))

    /// 색 판정은 SwiftUI 그리기 스레드에서도 불림. 메인 전용(기본 격리)이면 그 자리에서 앱이 멈춤
    nonisolated private static func dynamic(_ light: UIColor, _ dark: UIColor) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? dark : light })
    }
}

extension UIColor {
    nonisolated convenience init(rgb: UInt32) {
        self.init(
            red: CGFloat((rgb >> 16) & 0xFF) / 255,
            green: CGFloat((rgb >> 8) & 0xFF) / 255,
            blue: CGFloat(rgb & 0xFF) / 255,
            alpha: 1
        )
    }
}

/// 모서리 반경. 바깥일수록 큼(DESIGN 16). 눌리는 것·배지는 Capsule
enum Radius {
    /// 카드. 폰 폭은 웹의 xl
    static let card: CGFloat = 16
    /// 카드 안 상자·통계 격자
    static let inner: CGFloat = 16
    /// 입력칸·안내 상자
    static let field: CGFloat = 12
    /// 차트 막대의 위 끝
    static let bar: CGFloat = 4
}

/// 곡선 하나(ease-apple)와 누른 버튼의 복귀(ease-spring). 위계는 시간으로(DESIGN 9)
enum Motion {
    static func apple(_ duration: Double) -> Animation {
        .timingCurve(0.16, 1, 0.3, 1, duration: duration)
    }

    static let spring = Animation.timingCurve(0.34, 1.56, 0.64, 1, duration: 0.45)
    static let press = Animation.timingCurve(0.16, 1, 0.3, 1, duration: 0.12)
    static let reveal = apple(0.36)
    static let draw = apple(0.7)

    /// 숫자 굴러가기. 변화 폭에 비례(0.45~1.4s)
    static func roll(from old: Double, to new: Double) -> Animation {
        let change = abs(new - old)
        let duration = min(1.4, max(0.45, 0.45 + log10(max(change, 1)) * 0.2))
        return .timingCurve(0.16, 1, 0.3, 1, duration: duration)
    }
}

/// 타입 스케일(DESIGN 6). Dynamic Type 을 따르도록 iOS 글자 크기 단계에 얹음
/// 웹 px 과 iOS 기본 크기가 같은 단계를 고름: body 15 = subheadline, caption 13 = footnote …
enum TypeStyle {
    case eyebrow, title, figure, section, lede, body, caption, unit, axis

    var font: Font {
        switch self {
        case .eyebrow: return .caption2.weight(.medium)
        case .title: return .largeTitle.weight(.semibold)
        case .figure: return .title2
        case .section: return .headline
        case .lede: return .callout
        case .body: return .subheadline
        case .caption: return .footnote
        case .unit: return .caption2
        case .axis: return .system(size: 10)
        }
    }

    /// 자간(pt). 웹 em 값 × 기본 크기. 한국어 눈썹은 0.06em(벌리면 "계 정")
    var tracking: CGFloat {
        switch self {
        case .eyebrow: return 0.66
        case .title: return -1.36
        case .figure: return -0.66
        case .section: return -0.37
        case .lede: return -0.18
        case .body: return -0.15
        default: return 0
        }
    }
}

extension View {
    func type(_ style: TypeStyle) -> some View {
        font(style.font).tracking(style.tracking)
    }
}

/// 차체 색(서버 VehicleColor). 유리 뒤의 빛으로만 씀. 글자·버튼·상태에는 쓰지 않음(DESIGN 3 의 예외)
/// 색마다 세 톤: 본색 · glint(빛 받는 면) · deep(돌아선 면)
enum CarPaint {
    static let all = ["WHITE", "SILVER", "GRAY", "BLACK", "RED", "BLUE", "GREEN", "YELLOW", "ORANGE", "BROWN"]

    enum Tone { case deep, core, glint }

    private struct Tones {
        let core, glint, deep: UInt32
        /// 글자 자리에서 AA 를 넘는 최대 세기
        let level: Double
    }

    /// (라이트, 다크). 웹 index.css 의 --paint-* 와 같은 값(paint.test.ts 가 대조)
    private static let tones: [String: (Tones, Tones)] = [
        "WHITE": (
            .init(core: 0xC9D3DE, glint: 0xF2D9C4, deep: 0xB4C0EA, level: 0.99),
            .init(core: 0xDFE5EE, glint: 0xFFF0E0, deep: 0x8F9FD0, level: 0.23)
        ),
        "SILVER": (
            .init(core: 0xA9B2BD, glint: 0xD3DBE6, deep: 0x8A98BF, level: 0.7),
            .init(core: 0xAEB7C4, glint: 0xE6EDF6, deep: 0x6D7BA6, level: 0.29)
        ),
        "GRAY": (
            .init(core: 0x7A828C, glint: 0xB0B8C6, deep: 0x5F6A88, level: 0.41),
            .init(core: 0x7D8590, glint: 0xBCC4D2, deep: 0x505C80, level: 0.41)
        ),
        "BLACK": (
            .init(core: 0x3A4048, glint: 0x8D9AB4, deep: 0x3D4270, level: 0.27),
            .init(core: 0x4A5260, glint: 0x93A2C0, deep: 0x353C66, level: 0.69)
        ),
        "RED": (
            .init(core: 0xE0353C, glint: 0xFF8D5E, deep: 0xA81F5C, level: 0.31),
            .init(core: 0xE03A42, glint: 0xFF8A5C, deep: 0x8C1D52, level: 0.49)
        ),
        "BLUE": (
            .init(core: 0x2F6BDE, glint: 0x62C4F5, deep: 0x5A43CF, level: 0.34),
            .init(core: 0x3570EA, glint: 0x63C8FF, deep: 0x4B37BD, level: 0.47)
        ),
        "GREEN": (
            .init(core: 0x2E9E62, glint: 0xA9D65C, deep: 0x10808A, level: 0.42),
            .init(core: 0x2EA566, glint: 0xB4E06A, deep: 0x0E6F7C, level: 0.38)
        ),
        "YELLOW": (
            .init(core: 0xF0B915, glint: 0xFFE68A, deep: 0xF0862E, level: 0.82),
            .init(core: 0xE8B41E, glint: 0xFFE99A, deep: 0xB8601C, level: 0.29)
        ),
        "ORANGE": (
            .init(core: 0xF0782A, glint: 0xFFC45E, deep: 0xD9414A, level: 0.46),
            .init(core: 0xEE7A2C, glint: 0xFFCB70, deep: 0xA8323E, level: 0.37)
        ),
        "BROWN": (
            .init(core: 0x8F5B38, glint: 0xDBA56C, deep: 0x74394A, level: 0.33),
            .init(core: 0xA0683F, glint: 0xE6B27C, deep: 0x6B3444, level: 0.48)
        ),
    ]

    /// 그릴 색. 모르는 값·null 은 빼고 같은 색은 한 번만, 셋까지
    static func shown(_ names: [String?]) -> [String] {
        names.compactMap(\.self).reduce(into: []) { result, name in
            if tones[name] != nil, !result.contains(name), result.count < 3 { result.append(name) }
        }
    }

    static func light(_ name: String?, _ tone: Tone) -> Color {
        guard let name, let (light, dark) = tones[name] else { return .clear }
        switch tone {
        case .deep: return dynamic(light.deep, dark.deep)
        case .core: return dynamic(light.core, dark.core)
        case .glint: return dynamic(light.glint, dark.glint)
        }
    }

    static func level(_ name: String?, _ scheme: ColorScheme) -> Double {
        guard let name, let (light, dark) = tones[name] else { return 0 }
        return scheme == .dark ? dark.level : light.level
    }

    /// 고르는 칸의 견본. 실제 차 색(빛 값과 달리 테마로 옮기지 않고 불투명)
    static func swatch(_ name: String) -> Color {
        switch name {
        case "WHITE": return Color(UIColor(rgb: 0xF7F7F5))
        case "SILVER": return Color(UIColor(rgb: 0xC0C5CC))
        case "GRAY": return Color(UIColor(rgb: 0x6E747C))
        case "BLACK": return Color(UIColor(rgb: 0x18191C))
        case "RED": return Color(UIColor(rgb: 0xE0353C))
        case "BLUE": return Color(UIColor(rgb: 0x2F6BDE))
        case "GREEN": return Color(UIColor(rgb: 0x2E9E62))
        case "YELLOW": return Color(UIColor(rgb: 0xF0B915))
        case "ORANGE": return Color(UIColor(rgb: 0xF0782A))
        case "BROWN": return Color(UIColor(rgb: 0x8F5B38))
        default: return .clear
        }
    }

    static func label(_ name: String) -> String {
        switch name {
        case "WHITE": return String(localized: "흰색", bundle: .app)
        case "SILVER": return String(localized: "은색", bundle: .app)
        case "GRAY": return String(localized: "회색", bundle: .app)
        case "BLACK": return String(localized: "검정", bundle: .app)
        case "RED": return String(localized: "빨강", bundle: .app)
        case "BLUE": return String(localized: "파랑", bundle: .app)
        case "GREEN": return String(localized: "초록", bundle: .app)
        case "YELLOW": return String(localized: "노랑", bundle: .app)
        case "ORANGE": return String(localized: "주황", bundle: .app)
        case "BROWN": return String(localized: "갈색", bundle: .app)
        default: return name
        }
    }

    nonisolated private static func dynamic(_ light: UInt32, _ dark: UInt32) -> Color {
        let l = UIColor(rgb: light), d = UIColor(rgb: dark)
        return Color(UIColor { $0.userInterfaceStyle == .dark ? d : l })
    }
}
