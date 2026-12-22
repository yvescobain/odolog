import SwiftUI

/// 탭 바 위의 유리 바. 어느 탭에서든 차를 골라 새 기록 폼으로 바로(빠른 동작과 같은 길)
/// 탭 바가 접히면 시스템이 탭 옆으로 옮겨 작게 그림
struct RecordAccessory: View {
    @Environment(AppRouter.self) private var router
    @Environment(\.tabViewBottomAccessoryPlacement) private var placement

    private var quickActions = QuickActions.shared

    var body: some View {
        if let vehicles = quickActions.vehicles, !vehicles.isEmpty {
            Menu {
                if vehicles.count == 1 {
                    actions(vehicles[0])
                } else {
                    ForEach(vehicles) { vehicle in
                        Section {
                            actions(vehicle)
                        } header: {
                            Text(verbatim: "\(vehicle.modelName) · \(vehicle.plateNumber)")
                        }
                    }
                }
            } label: {
                label(detail: vehicles.count == 1 ? vehicles[0].modelName : nil)
            }
            .menuOrder(.fixed)
        } else if quickActions.vehicles != nil {
            // 0대. 차량 탭의 등록 폼으로
            Button {
                router.registerVehicle()
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "plus")
                    Text("첫 차량 등록하기")
                }
                .accessoryText()
            }
        } else {
            // 홈 요약을 받기 전. 자리만 지킴
            label(detail: nil)
                .opacity(0.4)
                .accessibilityHidden(true)
        }
    }

    private func label(detail: String?) -> some View {
        HStack(spacing: 8) {
            Image(systemName: "square.and.pencil")
            Text("새 기록 적기")
            // 펼친 자리에서만 차 이름. 접힌 자리는 좁아서 동작 이름만
            if let detail, placement != .inline {
                Text(verbatim: detail)
                    .foregroundStyle(Odo.muted)
                    .lineLimit(1)
            }
        }
        .accessoryText()
    }

    @ViewBuilder
    private func actions(_ vehicle: HomeSummary.VehicleLine) -> some View {
        if vehicle.isElectric {
            Button("충전 기록하기", systemImage: "bolt.car") { router.openVehicle(vehicle.id, newRecord: .fuel) }
        } else {
            Button("주유 기록하기", systemImage: "fuelpump") { router.openVehicle(vehicle.id, newRecord: .fuel) }
        }
        Button("정비 기록하기", systemImage: "wrench.and.screwdriver") { router.openVehicle(vehicle.id, newRecord: .maintenance) }
        Button("지출 기록하기", systemImage: "receipt") { router.openVehicle(vehicle.id, newRecord: .expense) }
    }
}

private extension View {
    func accessoryText() -> some View {
        self
            .type(.body)
            .fontWeight(.medium)
            .foregroundStyle(Odo.strong)
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
    }
}
