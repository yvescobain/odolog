import BotAvatarsKit
import SwiftUI

/// 캐릭터의 모양과 색. 계정에 저장(웹과 같은 값, 웹 companion-look.ts)
struct CompanionLook: Equatable {
    static let shapes = ["DROP", "CIRCLE", "PEBBLE", "CLOUD", "GHOST", "CAT", "DROID", "STAR"]
    /// 숨김
    static let none = "NONE"
    /// 화면 모드를 따르는 무채색
    static let auto = "AUTO"
    static let colors = [auto] + CarPaint.all

    var shape = "DROP"
    var color = auto

    init() {}

    /// 없거나 이 앱이 모르는 값이면 기본
    init(_ user: UserResponse?) {
        if let shape = user?.companionShape, shape == Self.none || Self.shapes.contains(shape) { self.shape = shape }
        if let color = user?.companionColor, Self.colors.contains(color) { self.color = color }
    }

    func with(shape: String) -> CompanionLook {
        var copy = self
        copy.shape = shape
        return copy
    }

    var isHidden: Bool { shape == Self.none }

    static func shapeLabel(_ shape: String) -> String {
        switch shape {
        case "CIRCLE": String(localized: "동그라미", bundle: .app)
        case "PEBBLE": String(localized: "조약돌", bundle: .app)
        case "CLOUD": String(localized: "구름", bundle: .app)
        case "GHOST": String(localized: "유령", bundle: .app)
        case "CAT": String(localized: "고양이", bundle: .app)
        case "DROID": String(localized: "로봇", bundle: .app)
        case "STAR": String(localized: "별", bundle: .app)
        case none: String(localized: "숨기기", bundle: .app)
        default: String(localized: "기름방울", bundle: .app)
        }
    }

    static func colorLabel(_ color: String) -> String {
        color == auto ? String(localized: "자동(화면 모드를 따름)", bundle: .app) : CarPaint.label(color)
    }
}

/// 상태를 말하는 자리에만(DESIGN 8-2). 뜻은 옆 글자가 말하므로 VoiceOver 에는 숨김
struct Companion: View {
    /// 자는 중 · 깨어 두리번거림 · 신나서 뜀
    enum Mood { case asleep, awake, happy }

    let mood: Mood
    let look: CompanionLook
    var size: CGFloat = 72
    /// 움직이지 않는 그림(고르는 칸)
    var still = false

    @Environment(\.colorScheme) private var scheme

    /// 저절로 뛰지 않음. 뛰는 것은 기뻐할 때와 눌렀을 때만
    private static let calm = BotAvatarJumpConfig(every: 0)

    var body: some View {
        if !look.isHidden {
            let auto = look.color == CompanionLook.auto
            BotAvatar(
                type: BotAvatarType(rawValue: look.shape.lowercased()) ?? .drop,
                face: .mouth,
                state: state,
                size: size,
                color: auto ? BotColor(scheme == .dark ? "#e4e4e8" : "#2c2c30") : BotColor(CarPaint.hex(look.color)),
                ink: auto ? BotColor(scheme == .dark ? "#17171a" : "#f4f4f6") : nil,
                saturation: auto ? 0.5 : 1,
                paused: still,
                // 웹과 같은 빛 방향
                light: 300,
                interactive: !still,
                jump: Self.calm
            )
            .allowsHitTesting(!still)
            .accessibilityHidden(true)
        }
    }

    private var state: BotAvatarState {
        switch mood {
        case .asleep: .sleeping
        case .awake: .default
        case .happy: .working
        }
    }
}
