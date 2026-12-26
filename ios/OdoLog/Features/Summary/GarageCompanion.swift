import SwiftUI

/// 홈의 주인공. 급한 정비가 있는지를 큰 캐릭터의 표정과 한마디로(웹 GarageCompanion)
struct GarageCompanion: View {
    let summary: HomeSummary
    /// 그 차의 정비 폼을 엶. nil 이면 종류를 고르지 않은 새 기록
    let record: (_ vehicleId: String, _ service: AppRouter.ServicePreset?) -> Void
    @Environment(AuthStore.self) private var auth
    @Environment(\.formatter) private var f
    /// 기록을 더하고 돌아옴. 잠깐만
    @State private var happy = false

    private var recorded: Bool { summary.vehicles.contains { $0.maintenanceCount > 0 } }
    private var overdue: Int { summary.vehicles.reduce(0) { $0 + $1.overdueServiceCount } }
    private var dueSoon: Int { summary.vehicles.reduce(0) { $0 + $1.dueSoonServiceCount } }

    /// 정비를 적은 적이 없으면 급한 것이 없는 게 아니라 모르는 것
    private var calm: Bool { recorded && overdue == 0 && dueSoon == 0 }

    /// 급한 순이라 첫 줄이 가장 급한 것. 여유 있는 것이면 꺼내지 않음
    private var first: HomeSummary.UpcomingService? {
        recorded ? summary.upcoming.first { $0.overdue || $0.dueSoon } : nil
    }

    private func name(_ item: HomeSummary.UpcomingService) -> String {
        ServiceType.name(of: item.type, custom: item.customTypeName)
    }

    private var status: String {
        if !recorded { return String(localized: "정비를 하나 적으면 다음 시점을\u{00A0}지켜봅니다.", bundle: .app) }
        guard let first else { return String(localized: "급한 정비가\u{00A0}없습니다.", bundle: .app) }
        return first.overdue
            ? String(localized: "\(name(first)), 할 때가\u{00A0}지났습니다.", bundle: .app)
            : String(localized: "\(name(first)), 곧 할\u{00A0}때입니다.", bundle: .app)
    }

    private func detail(_ item: HomeSummary.UpcomingService) -> String {
        let others = overdue + dueSoon - 1
        return [
            // 한 대면 어느 차인지 말할 것이 없음
            summary.vehicles.count > 1 ? item.vehicleName : nil,
            f.remaining(overdue: item.overdue, km: item.remainingKm, days: item.remainingDays),
            others > 0 ? String(localized: "그 밖에 \(f.count(others))건", bundle: .app) : nil,
        ].compactMap { $0 }.joined(separator: " · ")
    }

    var body: some View {
        let look = CompanionLook(auth.user)
        // 숨기면 줄째. 같은 내용을 아래 길과 카드가 말함
        if !look.isHidden {
            VStack(spacing: 20) {
                VStack(spacing: 24) {
                    Companion(mood: happy ? .happy : calm ? .asleep : .awake, look: look, size: 176)
                    VStack(spacing: 8) {
                        if happy {
                            Text("기록했습니다.")
                                .type(.lede)
                                .foregroundStyle(Odo.muted)
                        }
                        Text(status)
                            .type(.headline)
                            .foregroundStyle(Odo.strong)
                            .fixedSize(horizontal: false, vertical: true)
                        if let first {
                            Text(detail(first))
                                .type(.body)
                                .monospacedDigit()
                                .foregroundStyle(Odo.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .multilineTextAlignment(.center)
                }
                .accessibilityElement(children: .combine)

                if let first {
                    Button {
                        record(first.vehicleId, .init(type: first.type, customTypeName: first.customTypeName))
                    } label: {
                        Text("\(name(first)) 기록하기").lineLimit(1)
                    }
                    .buttonStyle(.primary)
                } else if !recorded, summary.vehicles.count == 1 {
                    // 여러 대면 어느 차인지 몰라 아래 카드에서 고름
                    Button("정비 기록하기") { record(summary.vehicles[0].id, nil) }
                        .buttonStyle(.primary)
                }
            }
            .frame(maxWidth: .infinity)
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
