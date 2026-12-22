import SwiftUI

/// 정비 이력 전체. 종류 필터, 쪽 단위로 더 읽기, 밀어서 삭제
struct MaintenanceListView: View {
    let vehicle: VehicleResponse

    @State private var filter: TypeChoice?
    @State private var customTypes: [CustomServiceType] = []
    @State private var records: [MaintenanceRecordResponse] = []
    /// 기록 id → 사진 수. 행의 카메라 표시
    @State private var photoCounts: [String: Int] = [:]
    @State private var page = 0
    @State private var hasNext = false
    @State private var loaded = false
    @State private var error: APIError?
    @State private var editing: MaintenanceRecordResponse?
    @State private var creating = false
    @State private var deleting: MaintenanceRecordResponse?
    @State private var actionError: String?
    /// 지금 차량 값. 여기서 적은 기록이 주행거리를 올리면 다음 폼의 기본값·급증 판정이 따라감
    @State private var latest: VehicleResponse?

    private var current: VehicleResponse { latest ?? vehicle }

    var body: some View {
        Group {
            if !loaded, let error {
                EmptyState(symbol: "exclamationmark.circle", title: String(localized: "정비 이력을 불러오지\u{00A0}못했습니다.", bundle: .app), message: error.displayMessage) {
                    Button("다시 시도") { Task { await reload() } }
                        .buttonStyle(.glass(.small))
                }
            } else if !loaded {
                ProgressView()
            } else if records.isEmpty {
                EmptyState(
                    symbol: "wrench.and.screwdriver",
                    title: filterName.map { String(localized: "\($0) 이력이 없습니다", bundle: .app) } ?? String(localized: "아직 등록된 정비 이력이 없습니다", bundle: .app)
                )
            } else {
                OdoList {
                    ForEach(records) { record in
                        Button { editing = record } label: { MaintenanceRow(record: record, photoCount: photoCounts[record.id] ?? 0) }
                            .buttonStyle(.row)
                            .swipeActions {
                                Button("삭제", role: .destructive) { deleting = record }
                                    .tint(Odo.destructiveFill)
                            }
                    }
                    if hasNext {
                        Button("더 보기") { Task { await loadMore() } }
                            .foregroundStyle(Odo.foreground)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Odo.background)
        .navigationTitle("정비 이력")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Picker("종류", selection: $filter) {
                        Text("전체").tag(TypeChoice?.none)
                        ForEach(ServiceType.allCases) { type in
                            Text(type.name).tag(TypeChoice?.some(.builtin(type)))
                        }
                        ForEach(customTypes) { custom in
                            Text(custom.name).tag(TypeChoice?.some(.custom(custom.id)))
                        }
                    }
                } label: {
                    Label("종류", systemImage: filter == nil ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill")
                }
            }
            ToolbarItem(placement: .primaryAction) {
                Button("정비 기록", systemImage: "plus") { creating = true }
            }
        }
        .task(id: filter) {
            loaded = false
            await reload()
        }
        .task { customTypes = (try? await ServiceTypesAPI.list(vehicleId: vehicle.id)) ?? [] }
        .refreshable { await reload() }
        // 사진은 저장과 따로 올라가므로 취소로 닫아도 수를 다시 셈
        .sheet(item: $editing, onDismiss: { Task { photoCounts = await PhotosAPI.counts(vehicle.id) } }) { record in
            MaintenanceFormView(vehicle: current, record: record) { Task { await reload() } }
        }
        .sheet(isPresented: $creating) {
            MaintenanceFormView(vehicle: current, record: nil) { Task { await reload() } }
        }
        .confirmationDialog("이 정비 기록을\u{00A0}삭제할까요?", isPresented: Binding(presenting: $deleting), titleVisibility: .visible, presenting: deleting) { record in
            Button("삭제", role: .destructive) { delete(record) }
            Button("취소", role: .cancel) { deleting = nil }
        }
        .alert("삭제하지 못했습니다", isPresented: Binding(presenting: $actionError)) {
            Button("확인") { actionError = nil }
        } message: {
            Text(actionError ?? "")
        }
    }

    private var filterName: String? {
        switch filter {
        case nil: nil
        case let .builtin(type): type.name
        case let .custom(id): customTypes.first { $0.id == id }?.name ?? String(localized: "내 종류", bundle: .app)
        }
    }

    private func reload() async {
        do {
            async let list = MaintenanceAPI.list(vehicle.id, page: 0, type: filter)
            async let fetched = VehiclesAPI.fetch(vehicle.id)
            let first = try await list
            latest = try await fetched
            records = first.items
            photoCounts = await PhotosAPI.counts(vehicle.id)
            page = 0
            hasNext = first.hasNext
            loaded = true
            error = nil
        } catch {
            // 화면을 떠나 취소된 조회는 오류로 보이지 않게
            if case .cancelled = error.api { return }
            self.error = error.api
        }
    }

    private func loadMore() async {
        guard let next = try? await MaintenanceAPI.list(vehicle.id, page: page + 1, type: filter) else { return }
        let known = Set(records.map(\.id))
        records += next.items.filter { !known.contains($0.id) }
        page += 1
        hasNext = next.hasNext
    }

    private func delete(_ record: MaintenanceRecordResponse) {
        deleting = nil
        Task {
            do throws(APIError) {
                try await MaintenanceAPI.delete(vehicle.id, record.id)
                records.removeAll { $0.id == record.id }
                await reload()
            } catch {
                actionError = error.displayMessage
            }
        }
    }
}
