import SwiftUI

/// 차량 상세. 새 기록 적기 → 자동 계산(다음 정비·연비) → 일정 → 내 기록 순(웹과 같은 묶음)
struct VehicleDetailView: View {
    let vehicleId: String

    /// 시작하기 안내를 닫았는지. 차량마다 따로
    @AppStorage private var gettingStartedHidden: Bool

    init(vehicleId: String) {
        self.vehicleId = vehicleId
        _gettingStartedHidden = AppStorage(wrappedValue: false, GettingStartedCard.hiddenKey(vehicleId))
    }

    struct Detail {
        var vehicle: VehicleResponse
        var nextServices: [NextServiceResponse]
        var fuel: FuelSummaryResponse
        var maintenance: Page<MaintenanceRecordResponse>
        var fuelRecords: Page<FuelRecordResponse>
        var expenses: Page<ExpenseResponse>
        var renewals: [RenewalResponse]
        /// 기록 id → 사진 수. 못 받으면 비어 표시만 빠짐
        var photoCounts: [String: Int]
    }

    enum Sheet: Identifiable {
        case odometer, editVehicle, newMaintenance, newFuel, newExpense, quickService, newRenewal, share
        case editMaintenance(MaintenanceRecordResponse)
        case editFuel(FuelRecordResponse)
        case editExpense(ExpenseResponse)
        case editRenewal(RenewalResponse)
        case interval(NextServiceResponse)

        var id: String {
            switch self {
            case .odometer: return "odometer"
            case .editVehicle: return "editVehicle"
            case .newMaintenance: return "newMaintenance"
            case .newFuel: return "newFuel"
            case .newExpense: return "newExpense"
            case .quickService: return "quickService"
            case .newRenewal: return "newRenewal"
            case .share: return "share"
            case let .editRenewal(renewal): return "r" + renewal.id
            case let .editMaintenance(record): return "m" + record.id
            case let .editFuel(record): return "f" + record.id
            case let .editExpense(record): return "e" + record.id
            case let .interval(service): return "i" + service.type
            }
        }
    }

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss
    @Environment(AppRouter.self) private var router
    @Environment(AuthStore.self) private var auth

    @State private var loader = Loader<Detail>()
    @State private var outbox = Outbox.shared
    /// 연결 없이 처음 연 화면의 마지막 차량 값. 새 기록만 적을 수 있음
    @State private var offlineVehicle: VehicleResponse?
    @State private var sheet: Sheet?
    /// 홈의 캐릭터가 꺼낸 정비. 폼을 닫으면 비움
    @State private var servicePreset: AppRouter.ServicePreset?
    @State private var confirmDelete = false
    @State private var confirmLeave = false
    @State private var actionError: String?

    /// 지우기 전에 묻는 기록
    enum PendingDelete: Identifiable {
        case maintenance(MaintenanceRecordResponse)
        case fuel(FuelRecordResponse)
        case expense(ExpenseResponse)
        case renewal(RenewalResponse)

        var id: String {
            switch self {
            case let .maintenance(record): return "m" + record.id
            case let .fuel(record): return "f" + record.id
            case let .expense(record): return "e" + record.id
            case let .renewal(renewal): return "r" + renewal.id
            }
        }
    }

    @State private var pendingDelete: PendingDelete?
    /// 했음을 누르면 사라지는 한 번뿐인 일. 먼저 물음
    @State private var pendingOnce: RenewalResponse?
    /// 했음을 보내는 중인 일정. 두 번 누름 방지
    @State private var completing: String?

    var body: some View {
        Group {
            if loader.value == nil, let offlineVehicle {
                offlineContent(offlineVehicle)
            } else {
                LoadStateView(loader: loader, retry: reload) { detail in
                    content(detail)
                }
            }
        }
        .toolbar {
            if let vehicle = loader.value?.vehicle {
                ToolbarItem(placement: .primaryAction) {
                    // 공유받은 차는 기록만. 차량 정보·공유·삭제는 주인만(서버 403)
                    Menu {
                        if !vehicle.isShared {
                            Button("차량 정보 수정", systemImage: "pencil") { sheet = .editVehicle }
                        }
                        Button("주행거리 갱신", systemImage: "gauge.with.dots.needle.67percent") { sheet = .odometer }
                        if !vehicle.isShared {
                            Button("함께 쓰기", systemImage: "person.2") { sheet = .share }
                        }
                        Divider()
                        if vehicle.isShared {
                            Button("공유 그만두기", systemImage: "person.crop.circle.badge.minus", role: .destructive) { confirmLeave = true }
                        } else {
                            Button("차량 삭제", systemImage: "trash", role: .destructive) { confirmDelete = true }
                        }
                    } label: {
                        Label("더 보기", systemImage: "ellipsis")
                    }
                }
            }
        }
        .task {
            await reload()
            openPendingForm()
        }
        .refreshable { await reload() }
        // 이 화면이 떠 있는 채로 같은 차의 빠른 동작을 누른 경우
        .onChange(of: router.pendingForm) { openPendingForm() }
        // 기기에 남았던 새 기록이 서버에 들어감. 주행거리·계산이 바뀜
        .onChange(of: outbox.deliveredRevision) { Task { await reload() } }
        // 사진은 기록 저장과 따로 올라가므로 취소로 닫아도 수를 다시 셈
        .sheet(item: $sheet, onDismiss: {
            servicePreset = nil
            // 연결이 없으면 빈 수로 덮지 않음
            guard Connectivity.shared.isOnline else { return }
            Task {
                let counts = await PhotosAPI.counts(vehicleId)
                loader.value?.photoCounts = counts
            }
        }) { sheet in
            if let vehicle = loader.value?.vehicle ?? offlineVehicle {
                sheetView(sheet, vehicle: vehicle)
            }
        }
        .confirmationDialog("이 차의 공유를 그만둘까요?", isPresented: $confirmLeave, titleVisibility: .visible) {
            Button("공유 그만두기", role: .destructive, action: leaveShare)
            Button("취소", role: .cancel) {}
        } message: {
            Text("다시 보려면 새 초대가\u{00A0}필요합니다.\n적은 기록은 차에\u{00A0}남습니다.")
        }
        .confirmationDialog("이 차량을 삭제할까요?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("차량 삭제", role: .destructive, action: deleteVehicle)
        } message: {
            Text("이 차량과 그 기록 전부, 사진까지 모두\u{00A0}삭제됩니다.\n먼저 내 정보에서 내보내기를 해 두면 나중에 가져올 수\u{00A0}있습니다.")
        }
        .confirmationDialog(deleteTitle, isPresented: Binding(presenting: $pendingDelete), titleVisibility: .visible, presenting: pendingDelete) { target in
            Button("삭제", role: .destructive) { deleteRecord(target) }
            Button("취소", role: .cancel) { pendingDelete = nil }
        } message: { target in
            if case let .fuel(record) = target {
                if record.isCharge {
                    Text("지운 기록의 충전량이 함께 사라져 다음 기록의 전비가 실제보다 높게\u{00A0}나옵니다.")
                } else {
                    Text("지운 기록의 주유량이 함께 사라져 다음 기록의 연비가 실제보다 높게\u{00A0}나옵니다.")
                }
            }
        }
        .confirmationDialog("한 번뿐인 일이라 했음을 누르면 목록에서\u{00A0}사라집니다.", isPresented: Binding(presenting: $pendingOnce), titleVisibility: .visible, presenting: pendingOnce) { renewal in
            Button("했음") { completeRenewal(renewal) }
            Button("취소", role: .cancel) { pendingOnce = nil }
        }
        .alert("처리하지 못했습니다", isPresented: Binding(presenting: $actionError)) {
            Button("확인") { actionError = nil }
        } message: {
            Text(actionError ?? "")
        }
    }

    private var deleteTitle: String {
        if case let .fuel(record) = pendingDelete {
            return record.isCharge
                ? String(localized: "이 충전 기록을\u{00A0}삭제할까요?", bundle: .app)
                : String(localized: "이 주유 기록을\u{00A0}삭제할까요?", bundle: .app)
        }
        if case .expense = pendingDelete { return String(localized: "이 지출 기록을\u{00A0}삭제할까요?", bundle: .app) }
        if case .renewal = pendingDelete { return String(localized: "이 일정을\u{00A0}지울까요?", bundle: .app) }
        return String(localized: "이 정비 이력을\u{00A0}삭제할까요?", bundle: .app)
    }

    @ViewBuilder
    private func content(_ detail: Detail) -> some View {
        let vehicle = detail.vehicle
        Screen(
            // 차량 식별은 번호판
            eyebrow: vehicle.plateNumber,
            title: vehicle.displayName,
            description: [
                vehicle.modelYear.map { String(localized: "\(String($0))년식", bundle: .app) } ?? String(localized: "연식 미상", bundle: .app),
                vehicle.ownerNickname.map { String(localized: "\($0) 님이 공유함", bundle: .app) },
            ].compactMap { $0 }.joined(separator: " · "),
            usesColumns: true
        ) {
            VStack(alignment: .leading, spacing: 40) {
                VehiclePicture(vehicle: vehicle) { loader.value?.vehicle = $0 }

                // 이 차의 지금과 앞길 한 장(웹과 같은 자리)
                VehicleRoad(services: detail.nextServices, odometer: vehicle.odometer)

                AdaptiveColumns(spacing: 40) {
                    OdometerHero(odometer: vehicle.odometer) { sheet = .odometer }

                    quickRecord(vehicle)

                    OutboxCard(vehicleId: vehicleId)

                    // 타던 차의 첫 단계 안내. 다 끝나거나 닫으면 자리째 사라짐
                    if GettingStartedCard.isVisible(hidden: gettingStartedHidden, serviceCount: detail.maintenance.totalElements, fuel: detail.fuel) {
                        GettingStartedCard(
                            serviceCount: detail.maintenance.totalElements,
                            fuel: detail.fuel,
                            openQuickService: { sheet = .quickService },
                            openFuel: { sheet = .newFuel },
                            electric: vehicle.isElectric,
                            hidden: $gettingStartedHidden
                        )
                    }

                    VStack(alignment: .leading, spacing: 20) {
                        GroupHeading(
                            symbol: "sparkles",
                            title: "자동 계산",
                            hint: "적어 둔 기록으로 계산한\u{00A0}값입니다."
                        )
                        // 주기는 차의 설정이라 주인만
                        NextServiceCard(services: detail.nextServices, editInterval: vehicle.isShared ? nil : { sheet = .interval($0) })
                        if vehicle.takesFuel {
                            FuelSummaryCard(vehicleId: vehicleId, summary: detail.fuel, plugIn: vehicle.isPlugIn) { Task { await reload() } }
                        }
                        if vehicle.takesCharge, let electric = detail.fuel.electric {
                            ElectricSummaryCard(vehicleId: vehicleId, summary: detail.fuel, electric: electric, showTotals: vehicle.isElectric) { Task { await reload() } }
                        }
                    }
                } trailing: {
                    // 직접 적는 앞날. 계산도 이력도 아니라 따로 묶음
                    VStack(alignment: .leading, spacing: 20) {
                        GroupHeading(
                            symbol: "calendar.badge.clock",
                            title: "일정",
                            hint: "했음을 누르면 다음 마감으로\u{00A0}넘어갑니다."
                        )
                        RenewalCard(
                            renewals: detail.renewals,
                            completing: completing,
                            add: { sheet = .newRenewal },
                            edit: { sheet = .editRenewal($0) },
                            complete: { renewal in
                                if renewal.repeatMonths == nil { pendingOnce = renewal } else { completeRenewal(renewal) }
                            },
                            delete: { pendingDelete = .renewal($0) }
                        )
                    }

                    VStack(alignment: .leading, spacing: 20) {
                        GroupHeading(
                            symbol: "wrench.adjustable",
                            title: "내 기록",
                            hint: "직접 적은\u{00A0}기록입니다."
                        )
                        maintenanceCard(detail, vehicle: vehicle)
                        fuelCard(detail, vehicle: vehicle)
                        expenseCard(detail, vehicle: vehicle)
                    }

                    Card(title: "연간 리포트", description: "한 해의 유지비, 주행 거리, 정비를 모아\u{00A0}봅니다.") {
                        NavigationLink {
                            AnnualReportView(vehicle: vehicle)
                        } label: {
                            MoreLink(text: String(localized: "리포트 보기", bundle: .app))
                        }
                        .buttonStyle(.row)
                    }

                    VStack(alignment: .leading, spacing: 8) {
                        if let owner = vehicle.ownerNickname, vehicle.isShared {
                            Button("공유 그만두기", role: .destructive) { confirmLeave = true }
                                .buttonStyle(.ghost(.small, role: .destructive))
                                .padding(.leading, -14)
                            Text("\(owner) 님이 공유한 차입니다.\n그만두면 내 목록에서 사라지고, 적은 기록은 차에\u{00A0}남습니다.")
                                .type(.caption)
                                .foregroundStyle(Odo.muted)
                        } else {
                            Button("차량 삭제", role: .destructive) { confirmDelete = true }
                                .buttonStyle(.ghost(.small, role: .destructive))
                                .padding(.leading, -14)
                            Text("삭제하면 정비 이력과 주유·지출 기록도 함께\u{00A0}사라집니다.")
                                .type(.caption)
                                .foregroundStyle(Odo.muted)
                        }
                    }
                }
            }
        }
    }

    /// 연결 없이 처음 연 화면. 마지막으로 받은 차량 값과 새 기록 버튼, 보내지 못한 기록만
    private func offlineContent(_ vehicle: VehicleResponse) -> some View {
        Screen(
            eyebrow: vehicle.plateNumber,
            title: vehicle.displayName,
            description: String(localized: "연결이 없어 마지막으로 받은 정보를\u{00A0}보여 줍니다.", bundle: .app)
        ) {
            VStack(alignment: .leading, spacing: 40) {
                OdometerHero(odometer: vehicle.odometer, update: nil)
                quickRecord(vehicle)
                OutboxCard(vehicleId: vehicleId)
                Card {
                    EmptyState(
                        symbol: "wifi.slash",
                        title: String(localized: "연결되면 계산과 기록 목록이\u{00A0}보입니다", bundle: .app),
                        message: String(localized: "새 기록은 지금 적어 두면 연결될 때\u{00A0}보냅니다.\n고치기와 지우기는 연결된 뒤에 할 수\u{00A0}있습니다.", bundle: .app)
                    ) {
                        Button("다시 시도") { Task { await reload() } }
                            .buttonStyle(.glass(.small))
                    }
                }
            }
        }
    }

    /// 맨 위 버튼 셋. 화면에서 채운 버튼은 정비 하나뿐, 지출은 덜 자주라 아래 줄 작은 버튼
    private func quickRecord(_ vehicle: VehicleResponse) -> some View {
        Card(title: "새 기록 적기") {
            VStack(alignment: .leading, spacing: 10) {
            AdaptiveStack(spacing: 10) {
                Button { sheet = .newMaintenance } label: {
                    Label("정비 기록하기", systemImage: "wrench.and.screwdriver")
                }
                .buttonStyle(.primary(.regular, fullWidth: true))
                Button { sheet = .newFuel } label: {
                    if vehicle.isElectric {
                        Label("충전 기록하기", systemImage: "bolt.car")
                    } else {
                        Label("주유 기록하기", systemImage: "fuelpump")
                    }
                }
                .buttonStyle(.glass(.regular, fullWidth: true))
            }
            .labelStyle(.titleOnly)
            Button { sheet = .newExpense } label: {
                Label("지출 기록하기", systemImage: "receipt")
            }
            .buttonStyle(.glass(.regular, fullWidth: true))
            .labelStyle(.titleOnly)
            }
        }
    }

    private func maintenanceCard(_ detail: Detail, vehicle: VehicleResponse) -> some View {
        Card {
            CardHeader(title: "정비 이력") {
                Button("정비 추가", systemImage: "plus") { sheet = .newMaintenance }
                    .labelStyle(.iconOnly)
                    .buttonStyle(.glass(.small))
            }
            if detail.maintenance.items.isEmpty {
                Text("아직 등록된 정비 이력이\u{00A0}없습니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            } else {
                RowList(data: detail.maintenance.items) { record in
                    Button { sheet = .editMaintenance(record) } label: { MaintenanceRow(record: record, photoCount: detail.photoCounts[record.id] ?? 0) }
                        .buttonStyle(.row)
                        .contextMenu {
                            Button("수정", systemImage: "pencil") { sheet = .editMaintenance(record) }
                            Button("삭제", systemImage: "trash", role: .destructive) { pendingDelete = .maintenance(record) }
                        }
                }
                NavigationLink {
                    MaintenanceListView(vehicle: vehicle)
                } label: {
                    MoreLink(text: String(localized: "전체 \(f.count(detail.maintenance.totalElements))건 보기", bundle: .app))
                }
                .buttonStyle(.row)
            }
        }
    }

    private func fuelCard(_ detail: Detail, vehicle: VehicleResponse) -> some View {
        Card {
            CardHeader(title: vehicle.isElectric ? "충전 기록" : vehicle.isPlugIn ? "주유·충전 기록" : "주유 기록") {
                Button(vehicle.isElectric ? "충전 추가" : vehicle.isPlugIn ? "주유·충전 추가" : "주유 추가", systemImage: "plus") { sheet = .newFuel }
                    .labelStyle(.iconOnly)
                    .buttonStyle(.glass(.small))
            }
            if detail.fuelRecords.items.isEmpty {
                Group {
                    if vehicle.isElectric {
                        Text("아직 충전 기록이\u{00A0}없습니다.\n두 번째 완충부터 전비가\u{00A0}계산됩니다.")
                    } else {
                        Text("아직 주유 기록이\u{00A0}없습니다.\n두 번째 기록부터 연비가\u{00A0}계산됩니다.")
                    }
                }
                .type(.caption)
                .foregroundStyle(Odo.muted)
            } else {
                RowList(data: detail.fuelRecords.items) { record in
                    Button { sheet = .editFuel(record) } label: { FuelRow(record: record, photoCount: detail.photoCounts[record.id] ?? 0) }
                        .buttonStyle(.row)
                        .contextMenu {
                            Button("수정", systemImage: "pencil") { sheet = .editFuel(record) }
                            Button("삭제", systemImage: "trash", role: .destructive) { pendingDelete = .fuel(record) }
                        }
                }
                NavigationLink {
                    FuelListView(vehicle: vehicle)
                } label: {
                    MoreLink(text: String(localized: "전체 \(f.count(detail.fuelRecords.totalElements))건 보기", bundle: .app))
                }
                .buttonStyle(.row)
            }
        }
    }

    private func expenseCard(_ detail: Detail, vehicle: VehicleResponse) -> some View {
        Card {
            CardHeader(title: "기타 지출") {
                Button("지출 추가", systemImage: "plus") { sheet = .newExpense }
                    .labelStyle(.iconOnly)
                    .buttonStyle(.glass(.small))
            }
            if detail.expenses.items.isEmpty {
                Text("보험·세금·주차·통행료처럼 정비와 주유 밖에서 차에 든 돈을\u{00A0}적습니다.\n홈의 유지비에 함께\u{00A0}더해집니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            } else {
                RowList(data: detail.expenses.items) { record in
                    Button { sheet = .editExpense(record) } label: { ExpenseRow(record: record, photoCount: detail.photoCounts[record.id] ?? 0) }
                        .buttonStyle(.row)
                        .contextMenu {
                            Button("수정", systemImage: "pencil") { sheet = .editExpense(record) }
                            Button("삭제", systemImage: "trash", role: .destructive) { pendingDelete = .expense(record) }
                        }
                }
                NavigationLink {
                    ExpenseListView(vehicle: vehicle)
                } label: {
                    MoreLink(text: String(localized: "전체 \(f.count(detail.expenses.totalElements))건 보기", bundle: .app))
                }
                .buttonStyle(.row)
            }
        }
    }

    @ViewBuilder
    private func sheetView(_ sheet: Sheet, vehicle: VehicleResponse) -> some View {
        let refresh = { Task { await reload() } }
        // 새 기록 폼은 아직 안 보낸 기록의 주행거리까지 기준으로
        let base = auth.user.map { outbox.lifted(vehicle, owner: $0.email) } ?? vehicle
        switch sheet {
        case .odometer:
            OdometerSheet(vehicle: vehicle) { _ in _ = refresh() }
        case .editVehicle:
            VehicleFormView(mode: .edit(vehicle)) { _ in _ = refresh() }
        case .newMaintenance:
            MaintenanceFormView(vehicle: base, record: nil, preset: servicePreset) { _ = refresh() }
        case let .editMaintenance(record):
            MaintenanceFormView(vehicle: vehicle, record: record) { _ = refresh() }
        case .newFuel:
            FuelFormView(vehicle: base, record: nil) { _ = refresh() }
        case let .editFuel(record):
            FuelFormView(vehicle: vehicle, record: record) { _ = refresh() }
        case .newExpense:
            ExpenseFormView(vehicle: base, record: nil) { _ = refresh() }
        case let .editExpense(record):
            ExpenseFormView(vehicle: vehicle, record: record) { _ = refresh() }
        case .quickService:
            // 저장된 종류가 정비 목록·다음 정비·주행거리를 같이 바꿈
            QuickServiceView(vehicle: base) { _ = refresh() }
        case .share:
            ShareView(vehicleId: vehicleId)
        case let .interval(service):
            IntervalSheet(vehicleId: vehicleId, service: service) { _ = refresh() }
        case .newRenewal:
            RenewalFormView(vehicle: vehicle, renewal: nil) { _ = refresh() }
        case let .editRenewal(renewal):
            RenewalFormView(vehicle: vehicle, renewal: renewal) { _ = refresh() }
        }
    }

    /// 일곱 조회를 함께. 기록 하나가 주행거리·다음 정비·연비를 같이 바꿈
    /// 빠른 동작·링크로 온 새 기록 폼. 다른 폼이 열려 있으면 그 폼을 지키고 열지 않음
    private func openPendingForm() {
        guard let pending = router.pendingForm, pending.vehicleId == vehicleId, loader.value != nil || offlineVehicle != nil else { return }
        router.pendingForm = nil
        guard sheet == nil else { return }
        switch pending.kind {
        case .fuel: sheet = .newFuel
        case .maintenance:
            servicePreset = pending.service
            sheet = .newMaintenance
        case .services: sheet = .quickService
        case .expense: sheet = .newExpense
        }
    }

    private func reload() async {
        await loader.load {
            async let vehicle = VehiclesAPI.fetch(vehicleId)
            async let next = MaintenanceAPI.nextServices(vehicleId)
            async let fuel = FuelAPI.summary(vehicleId)
            async let maintenance = MaintenanceAPI.list(vehicleId, page: 0, type: nil, size: 5)
            async let fuelRecords = FuelAPI.list(vehicleId, page: 0, size: 5)
            async let expenses = ExpensesAPI.list(vehicleId, page: 0, size: 5)
            async let renewals = RenewalsAPI.list(vehicleId)
            async let photoCounts = PhotosAPI.counts(vehicleId)
            return try await Detail(
                vehicle: vehicle,
                nextServices: next,
                fuel: fuel,
                maintenance: maintenance,
                fuelRecords: fuelRecords,
                expenses: expenses,
                renewals: renewals,
                photoCounts: photoCounts
            )
        }
        if let vehicle = loader.value?.vehicle {
            OfflineCache.save(vehicle)
            offlineVehicle = nil
        } else if loader.value == nil, loader.error?.isConnectionProblem == true {
            offlineVehicle = OfflineCache.vehicle(vehicleId)
        }
    }

    private func deleteRecord(_ target: PendingDelete) {
        pendingDelete = nil
        Task {
            do throws(APIError) {
                switch target {
                case let .maintenance(record): try await MaintenanceAPI.delete(vehicleId, record.id)
                case let .fuel(record): try await FuelAPI.delete(vehicleId, record.id)
                case let .expense(record): try await ExpensesAPI.delete(vehicleId, record.id)
                case let .renewal(renewal): try await RenewalsAPI.delete(vehicleId, renewal.id)
                }
                // 주행거리·다음 정비·연비가 같이 바뀜
                await reload()
            } catch {
                actionError = error.displayMessage
            }
        }
    }

    /// 했음. 반복이면 다음 마감으로, 한 번뿐이면 사라짐
    private func completeRenewal(_ renewal: RenewalResponse) {
        pendingOnce = nil
        guard completing == nil else { return }
        completing = renewal.id
        Task {
            defer { completing = nil }
            do throws(APIError) {
                try await RenewalsAPI.complete(vehicleId, renewal.id, seenDueDate: renewal.dueDate)
                await reload()
            } catch {
                actionError = error.displayMessage
                // 다른 곳에서 먼저 처리됐으면(409) 지금 마감일을 보여 줌
                await reload()
            }
        }
    }

    /// 탭 바 위 버튼·아이콘 메뉴·위젯에서 없어진 차를 바로 뺌
    private func refreshGarage() async {
        if let user = auth.user { await WidgetSync.refresh(for: user) }
    }

    private func leaveShare() {
        Task {
            do throws(APIError) {
                try await SharesAPI.leave(vehicleId)
                dismiss()
                await refreshGarage()
            } catch {
                actionError = error.displayMessage
            }
        }
    }

    private func deleteVehicle() {
        Task {
            do throws(APIError) {
                try await VehiclesAPI.delete(vehicleId)
                dismiss()
                await refreshGarage()
            } catch {
                actionError = error.displayMessage
            }
        }
    }
}

/// 주행거리 히어로. 굵기 300 큰 숫자, 값이 바뀔 때만 굴러감
private struct OdometerHero: View {
    let odometer: Int
    /// nil 이면 버튼 없음(연결 없이 연 화면)
    let update: (() -> Void)?
    @Environment(\.formatter) private var f

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Eyebrow(String(localized: "주행거리", bundle: .app))
            HeroNumber(value: Double(odometer), text: f.distanceNumber(odometer), unit: f.units.distanceUnit, size: 44)
            if let update {
                Button("주행거리 갱신", action: update)
                    .buttonStyle(.glass(.small))
            }
        }
        .padding(.bottom, 28)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(alignment: .bottom) { Hairline() }
    }
}

/// 카드 끝의 "전체 보기" 줄
struct MoreLink: View {
    let text: String

    var body: some View {
        HStack {
            Text(text)
            Spacer()
            Image(systemName: "chevron.right")
                .font(.footnote)
                .foregroundStyle(Odo.faint)
        }
        .type(.caption)
        .foregroundStyle(Odo.muted)
        .padding(.top, 14)
        .overlay(alignment: .top) { Hairline() }
    }
}
