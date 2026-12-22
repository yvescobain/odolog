import SwiftUI

/// 홈 맨 위의 캐릭터와 한 줄. 급한 정비가 있는지를 표정과 글로(웹 GarageCompanion)
struct GarageCompanion: View {
    let summary: HomeSummary
    @Environment(AuthStore.self) private var auth
    @Environment(\.formatter) private var f
    /// 기록을 더하고 돌아옴. 잠깐만
    @State private var happy = false

    private var recorded: Bool { summary.vehicles.contains { $0.maintenanceCount > 0 } }
    private var overdue: Int { summary.vehicles.reduce(0) { $0 + $1.overdueServiceCount } }
    private var dueSoon: Int { summary.vehicles.reduce(0) { $0 + $1.dueSoonServiceCount } }

    /// 정비를 적은 적이 없으면 급한 것이 없는 게 아니라 모르는 것
    private var calm: Bool { recorded && overdue == 0 && dueSoon == 0 }

    private var status: String {
        if !recorded { return String(localized: "정비를 하나 적으면 다음 시점을\u{00A0}지켜봅니다.", bundle: .app) }
        if overdue > 0 { return String(localized: "지난 정비가 \(f.count(overdue))건\u{00A0}있습니다.", bundle: .app) }
        if dueSoon > 0 { return String(localized: "곧 할 정비가 \(f.count(dueSoon))건\u{00A0}있습니다.", bundle: .app) }
        return String(localized: "급한 정비가\u{00A0}없습니다.", bundle: .app)
    }

    var body: some View {
        let look = CompanionLook(auth.user)
        // 숨기면 줄째. 같은 내용을 아래 길과 카드가 말함
        if !look.isHidden {
            HStack(spacing: 16) {
                Companion(mood: happy ? .happy : calm ? .asleep : .awake, look: look)
                VStack(alignment: .leading, spacing: 2) {
                    if happy {
                        Text("기록했습니다.")
                            .fontWeight(.semibold)
                            .foregroundStyle(Odo.strong)
                    }
                    Text(status)
                        .foregroundStyle(Odo.foreground)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .type(.body)
                Spacer(minLength: 0)
            }
            .accessibilityElement(children: .combine)
            // 다른 화면에서 적고 돌아와 다시 읽은 합계가 늘었을 때
            .onChange(of: summary.recordCount) { old, new in
                if new > old { happy = true }
            }
            .task(id: happy) {
                guard happy else { return }
                try? await Task.sleep(for: .seconds(4))
                if !Task.isCancelled { happy = false }
            }
        }
    }
}
