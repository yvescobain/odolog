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
    /// 밀어서 나오는 삭제 버튼의 면. 시스템이 흰 글자를 얹어 두 모드 모두 진한 빨강. 안 주면 앱 tint(다크에선 흰색)를 물려받음
    static let destructiveFill = Color(UIColor(rgb: 0xC7362F))

    // 카카오 버튼에만. 카카오가 정한 색이라 테마를 따라가지 않음(웹 --kakao)
    static let kakao = Color(UIColor(rgb: 0xFEE500))
    static let onKakao = Color.black.opacity(0.85)
    // 구글 버튼에만. 구글이 정한 라이트·다크 색(웹 --google)
    static let google = dynamic(UIColor(rgb: 0xFFFFFF), UIColor(rgb: 0x131314))
    static let googleBorder = dynamic(UIColor(rgb: 0x747775), UIColor(rgb: 0x8E918F))
    static let onGoogle = dynamic(UIColor(rgb: 0x1F1F1F), UIColor(rgb: 0xE3E3E3))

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
    case eyebrow, title, headline, figure, section, lede, body, caption, unit, axis

    var font: Font {
        switch self {
        case .eyebrow: return .caption2.weight(.medium)
        case .title: return .largeTitle.weight(.semibold)
        case .headline: return .title.weight(.semibold)
        case .figure: return .title2.weight(.semibold)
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
        case .headline: return -0.98
        case .figure: return -0.33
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

/// 차체 색. 이름(서버 VehicleColor) 또는 직접 고른 #RRGGBB 한 문자열. 차를 구분하는 견본으로만. 화면 바탕·글자·버튼·상태에는 쓰지 않음(DESIGN 3)
enum CarPaint {
    static let all = ["WHITE", "SILVER", "GRAY", "BLACK", "RED", "BLUE", "GREEN", "YELLOW", "ORANGE", "BROWN"]

    /// 견본을 그릴 수 있는 색인지. 모르는 값(새 서버의 새 색)·null 은 견본 없음
    static func known(_ name: String?) -> String? {
        name.flatMap { all.contains($0) || isCustom($0) ? $0 : nil }
    }

    /// 색상판에서 직접 고른 색인지
    static func isCustom(_ name: String?) -> Bool {
        name?.wholeMatch(of: /#[0-9A-Fa-f]{6}/) != nil
    }

    /// 다크 바닥에서 색 없음의 빈 고리로 보일 만큼 어두운 색
    static func isNearBlack(_ name: String) -> Bool {
        guard isCustom(name) else { return name == "BLACK" }
        let value = rgb(name)
        return max(value >> 16, (value >> 8) & 255, value & 255) < 64
    }

    private static func rgb(_ custom: String) -> UInt32 {
        UInt32(custom.dropFirst(), radix: 16) ?? 0
    }

    /// 견본 색. 실제 차 색이라 테마와 무관. 웹 index.css 의 --swatch-* 와 같은 값(paint.test.ts 가 대조)
    static func swatch(_ name: String) -> Color {
        switch name {
        case "WHITE": return Color(UIColor(rgb: 0xF4F3EF))
        case "SILVER": return Color(UIColor(rgb: 0xB9BEC5))
        case "GRAY": return Color(UIColor(rgb: 0x5A6068))
        case "BLACK": return Color(UIColor(rgb: 0x141518))
        case "RED": return Color(UIColor(rgb: 0xB01C2B))
        case "BLUE": return Color(UIColor(rgb: 0x1F4E9E))
        case "GREEN": return Color(UIColor(rgb: 0x1F5C47))
        case "YELLOW": return Color(UIColor(rgb: 0xE2A91B))
        case "ORANGE": return Color(UIColor(rgb: 0xD65A22))
        case "BROWN": return Color(UIColor(rgb: 0x6E452D))
        default: return isCustom(name) ? Color(UIColor(rgb: rgb(name))) : .clear
        }
    }

    /// 견본 색의 #RRGGBB. 캐릭터처럼 색을 문자열로 받는 그림에
    static func hex(_ name: String) -> String {
        hex(swatch(name))
    }

    /// 넓은 색 화면에서 고른 색은 0~1 을 벗어날 수 있어 잘라 냄
    static func hex(_ color: Color) -> String {
        var (r, g, b, a): (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0)
        UIColor(color).getRed(&r, green: &g, blue: &b, alpha: &a)
        let parts = [r, g, b].map { Int((min(max($0, 0), 1) * 255).rounded()) }
        return String(format: "#%02X%02X%02X", parts[0], parts[1], parts[2])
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
        default: return isCustom(name) ? String(localized: "직접 고른 색", bundle: .app) : name
        }
    }
}
