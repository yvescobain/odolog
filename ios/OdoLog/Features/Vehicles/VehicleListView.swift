import SwiftUI

/// 차량 탭. 등록 순 최신부터, 지남·곧 수 표시(서버 계산)
struct VehicleListView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.formatter) private var f
    @Environment(AppRouter.self) private var router

    @State private var vehicles: [VehicleResponse] = []
    @State private var page = 0
    @State private var hasNext = false
    @State private var loaded = false
    @State private var error: APIError?
    @State private var registering = false

    var body: some View {
        @Bindable var router = router
        return NavigationStack(path: $router.vehiclePath) {
            content
                .navigationDestination(for: VehicleRoute.self) { route in
                    VehicleDetailView(vehicleId: route.id)
                }
                .sheet(isPresented: $registering) {
                    VehicleFormView(mode: .register) { saved in
                        router.vehiclePath.append(VehicleRoute(id: saved.id))
                        // 탭 바 위 버튼·아이콘 메뉴·위젯의 차 목록도. 홈을 다시 열기 전까지 옛 목록이 남지 않게
                        if let user = auth.user { Task { await WidgetSync.refresh(for: user) } }
                    }
                }
                .task { await reload() }
                .onChange(of: router.pendingRegister, initial: true) { _, wanted in
                    guard wanted else { return }
                    router.pendingRegister = false
                    registering = true
                }
                .refreshable { await reload() }
        }
    }

    private var content: some View {
        Screen(
            eyebrow: String(localized: "차고", bundle: .app),
            title: String(localized: "내 차량", bundle: .app),
            description: loaded && !vehicles.isEmpty ? String(localized: "\(f.count(vehicles.count))대를 관리 중입니다.", bundle: .app) : nil
        ) {
            Button("차량 등록") { registering = true }
                .buttonStyle(.primary(.small))
        } content: {
            if !loaded, let error {
                Card {
                    EmptyState(symbol: "exclamationmark.circle", title: String(localized: "차량 목록을 불러오지\u{00A0}못했습니다.", bundle: .app), message: error.displayMessage) {
                        Button("다시 시도") { Task { await reload() } }
                            .buttonStyle(.glass(.small))
                    }
                }
            } else if !loaded {
                ProgressView()
                    .frame(maxWidth: .infinity)
                    .padding(.top, 40)
            } else if vehicles.isEmpty {
                Card {
                    EmptyState(
                        symbol: "car",
                        title: String(localized: "아직 등록된 차량이 없습니다", bundle: .app),
                        message: String(localized: "지금 타는 차를 그대로\u{00A0}등록하세요.\n현재 주행거리와 기억나는 정비 몇 가지만 적으면 다음 정비 시점부터 바로\u{00A0}보입니다.", bundle: .app),
                        companion: CompanionLook(auth.user)
                    )
                }
            } else {
                // 괘선으로 나눈 행. 번호판은 번호판끼리, 주행거리는 주행거리끼리 세로로 맞음
                Card(padding: 20) {
                    // 색을 고른 차가 하나라도 있을 때만 견본 열을 둠
                    let showsPaint = vehicles.contains { CarPaint.known($0.paint) != nil }
                    RowList(data: vehicles) { vehicle in
                        NavigationLink(value: VehicleRoute(id: vehicle.id)) {
                            VehicleRow(vehicle: vehicle, showsPaint: showsPaint)
                        }
                        .buttonStyle(.row)
                    }
                    if hasNext {
                        Button("더 보기") { Task { await loadMore() } }
                            .buttonStyle(.glass(.small))
                            .frame(maxWidth: .infinity)
                    }
                }
            }
        }
    }

    private func reload() async {
        do {
            let first = try await VehiclesAPI.list(page: 0)
            vehicles = first.items
            // 연결 없이 차량 상세를 열 때 쓸 값
            first.items.forEach(OfflineCache.save)
            page = 0
            hasNext = first.hasNext
            loaded = true
            error = nil
        } catch {
            if case .cancelled = error.api { return }
            self.error = error.api
        }
    }

    private func loadMore() async {
        guard let next = try? await VehiclesAPI.list(page: page + 1) else { return }
        // 그 사이 등록된 차로 쪽이 밀려도 같은 차가 두 번 안 보이게
        let known = Set(vehicles.map(\.id))
        vehicles += next.items.filter { !known.contains($0.id) }
        page += 1
        hasNext = next.hasNext
    }
}

struct VehicleRow: View {
    let vehicle: VehicleResponse
    let showsPaint: Bool
    @Environment(\.formatter) private var f

    /// 색을 안 고른 차는 빈 고리. 이름의 왼쪽 줄이 행마다 어긋나지 않게
    @ViewBuilder private var paint: some View {
        if let name = CarPaint.known(vehicle.paint) {
            PaintChip(name: name, size: 24)
                .accessibilityElement()
                .accessibilityLabel(CarPaint.label(name))
        } else {
            Circle()
                .strokeBorder(Odo.border, lineWidth: 1)
                .frame(width: 24, height: 24)
                .accessibilityHidden(true)
        }
    }

    var body: some View {
        HStack(spacing: 12) {
            if showsPaint { paint }
            AdaptiveStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(vehicle.plateNumber)
                        .type(.unit)
                        .fontWeight(.medium)
                        .foregroundStyle(Odo.muted)
                    Text(vehicle.displayName)
                        .type(.section)
                        .foregroundStyle(Odo.strong)
                        .lineLimit(2)
                    // 공유받은 차는 주인을 같이. 지울 수 없는 차라는 것을 목록에서 먼저 말함
                    if let owner = vehicle.ownerNickname {
                        Text("\(owner) 님이 공유함")
                            .type(.caption)
                            .foregroundStyle(Odo.muted)
                    }
                    // 지난 정비 표시. 빨강 대신 테두리
                    let overdue = vehicle.overdueServiceCount ?? 0
                    let soon = vehicle.dueSoonServiceCount ?? 0
                    if overdue > 0 || soon > 0 {
                        HStack(spacing: 6) {
                            if overdue > 0 {
                                Tag(text: String(localized: "정비 \(f.count(overdue))건 지남", bundle: .app), emphasized: true)
                            }
                            if soon > 0 {
                                Tag(text: String(localized: "정비 \(f.count(soon))건 곧", bundle: .app))
                            }
                        }
                        .padding(.top, 2)
                    }
                }
                Spacer(minLength: 8)
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(f.distanceNumber(vehicle.odometer))
                        .font(.system(size: 22, weight: .semibold))
                        .tracking(-0.33)
                        .foregroundStyle(Odo.strong)
                    Text(f.units.distanceUnit)
                        .type(.unit)
                        .foregroundStyle(Odo.muted)
                }
                .monospacedDigit()
            }
            Image(systemName: "chevron.right")
                .font(.footnote)
                .foregroundStyle(Odo.faint)
        }
        .accessibilityElement(children: .combine)
    }
}
