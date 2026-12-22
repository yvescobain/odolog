import SwiftUI

/// 켜짐과 꺼짐이 두 모드 모두 또렷한 스위치. 시스템 스위치는 손잡이가 늘 흰색이라 다크의 흰 강조색 위에서 묻힘
struct OdoToggleStyle: ToggleStyle {
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        Button { configuration.isOn.toggle() } label: {
            HStack(spacing: 12) {
                configuration.label
                    .foregroundStyle(Odo.strong)
                    .frame(maxWidth: .infinity, alignment: .leading)
                track(on: configuration.isOn)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(isEnabled ? 1 : 0.4)
        .sensoryFeedback(.selection, trigger: configuration.isOn)
        // VoiceOver 에는 원래의 스위치로
        .accessibilityRepresentation {
            Toggle(isOn: configuration.$isOn) { configuration.label }
                .toggleStyle(.switch)
        }
    }

    private func track(on: Bool) -> some View {
        Capsule()
            .fill(on ? Odo.primary : Odo.wash)
            .overlay { Capsule().strokeBorder(on ? .clear : Odo.muted, lineWidth: 1.5) }
            .frame(width: 52, height: 30)
            .overlay(alignment: on ? .trailing : .leading) {
                Circle()
                    .fill(on ? Odo.onPrimary : Odo.muted)
                    .frame(width: on ? 22 : 18, height: on ? 22 : 18)
                    .padding(.horizontal, on ? 4 : 6)
            }
            .animation(reduceMotion ? nil : Motion.apple(0.2), value: on)
    }
}
