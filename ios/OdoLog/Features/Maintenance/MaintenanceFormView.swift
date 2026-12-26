import SwiftUI

/// 정비 기록 등록·수정. 비용·주행거리는 모르면 비움(0 과 다른 뜻, 규칙 8)
struct MaintenanceFormView: View {
    let vehicle: VehicleResponse
    let record: MaintenanceRecordResponse?
    /// 다른 화면에서 고르고 온 종류. 새 기록에서만
    var preset: AppRouter.ServicePreset? = nil
    let onSaved: () -> Void

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss
    @Environment(AuthStore.self) private var auth

    /// 새 기록은 고르기 전까지 nil. 기본값이 있으면 그냥 누른 저장이 그 종류의 주기를 오늘로 되돌림
    @State private var type: TypeChoice?
    @State private var customTypes: [CustomServiceType] = []
    @State private var date = Date()
    @State private var odometer = ""
    @State private var cost = ""
    @State private var memo = ""
    @State private var initialOdometer = ""
    @State private var initialCost = ""
    @State private var filled = false
    @State private var saving = false
    @State private var errorMessage: String?
    @State private var pendingJump: OdometerJump?

    /// 금액이 있던 기록은 그 통화, 비어 있던 기록·새 기록은 지금 통화
    private var currency: String {
        if let record, record.cost != nil { return record.currency }
        // 새 기록은 차 주인의 통화(공유받은 차)
        return vehicle.currency ?? f.currency
    }

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    Picker("정비 종류", selection: $type) {
                        if type == nil {
                            Text("고르세요").tag(TypeChoice?.none)
                        }
                        ForEach(ServiceType.allCases) { type in
                            Label(type.name, systemImage: type.symbol).tag(Optional(TypeChoice.builtin(type)))
                        }
                        // 내가 만든 종류. 고치는 기록의 종류가 아직 목록에 없으면 그 이름으로
                        ForEach(customOptions, id: \.id) { custom in
                            Label(custom.name, systemImage: "wrench.adjustable").tag(Optional(TypeChoice.custom(custom.id)))
                        }
                    }
                    RecordDateField(title: "정비한 날", date: $date, initial: record.flatMap { DateOnly.date(from: $0.serviceDate, timeZone: f.timeZone) })
                }

                Section {
                    NumberField(title: "그때 주행거리", text: $odometer, unit: f.units.distanceUnit, prompt: String(localized: "모름", bundle: .app))
                    NumberField(title: "비용", text: $cost, unit: currency, decimal: Money.fractionDigits(currency) > 0, prompt: String(localized: "모름", bundle: .app))
                } footer: {
                    Text("모르면 비워 두세요.\n주행거리가 없으면 다음 정비는 날짜로만\u{00A0}계산합니다.")
                }

                Section("메모") {
                    TextField("예: 합성유 5W-30", text: $memo, axis: .vertical)
                }

                // 사진은 기록 id 가 있어야 붙음. 등록 폼에서는 안내만
                if let record {
                    RecordPhotosSection(vehicleId: vehicle.id, target: .maintenance, recordId: record.id)
                } else {
                    Section {
                        Text("사진은 저장한 뒤 기록을 열어 붙일 수\u{00A0}있습니다.")
                            .type(.caption)
                            .foregroundStyle(Odo.muted)
                    }
                }

                if let errorMessage {
                    Section { FormError(message: errorMessage) }
                }

                if let record {
                    DeleteSection(question: "이 정비 기록을\u{00A0}삭제할까요?", busy: $saving) { () async throws(APIError) in
                        try await MaintenanceAPI.delete(vehicle.id, record.id)
                    } onDeleted: {
                        dismiss()
                        onSaved()
                    }
                }
            }
            .navigationTitle(record == nil ? "정비 기록" : "정비 기록 수정")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("취소") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장") { save() }.disabled(saving || type == nil)
                }
            }
            .odometerJumpConfirm($pendingJump) { save(jumpConfirmed: true) }
            .onAppear(perform: fill)
            // 못 읽어도 기본 종류로는 적을 수 있어 오류를 띄우지 않음
            .task {
                customTypes = (try? await ServiceTypesAPI.list(vehicleId: vehicle.id)) ?? []
                // 만든 종류는 이름으로 넘어옴. 그새 직접 골랐으면 그대로
                if record == nil, type == nil, let name = preset?.customTypeName,
                   let custom = customTypes.first(where: { $0.name == name }) {
                    type = .custom(custom.id)
                }
            }
        }
    }

    private var customOptions: [(id: String, name: String)] {
        var options = customTypes.map { (id: $0.id, name: $0.name) }
        if let record, let id = record.customTypeId, !options.contains(where: { $0.id == id }) {
            options.append((id: id, name: record.customTypeName ?? ""))
        }
        return options
    }

    private func fill() {
        guard !filled else { return }
        filled = true
        if let record {
            type = TypeChoice(type: record.type, customTypeId: record.customTypeId)
            date = DateOnly.date(from: record.serviceDate, timeZone: f.timeZone) ?? Date()
            odometer = record.serviceOdometer.map { NumberInput.text(Units.fromKm(Double($0), f.units), digits: 0) } ?? ""
            cost = record.cost.map { NumberInput.text(Money.fromMinor($0, record.currency), digits: Money.fractionDigits(record.currency)) } ?? ""
            memo = record.description ?? ""
        } else {
            if let preset, preset.customTypeName == nil, let builtin = ServiceType(rawValue: preset.type) {
                type = .builtin(builtin)
            }
            // 새 기록은 지금 차량 값에서 시작
            odometer = NumberInput.text(Units.fromKm(Double(vehicle.odometer), f.units), digits: 0)
        }
        initialOdometer = odometer
        initialCost = cost
    }

    /// 칸 → km. 손대지 않았으면 저장값 그대로
    private func resolvedOdometer() -> Result<Int?, InputProblem> {
        if odometer == initialOdometer {
            return .success(record?.serviceOdometer ?? (odometer.isEmpty ? nil : vehicle.odometer))
        }
        guard !odometer.trimmed.isEmpty else { return .success(nil) }
        guard let value = NumberInput.parse(odometer), value >= 0 else {
            return .failure(InputProblem(String(localized: "주행거리를 숫자로 적어\u{00A0}주세요.", bundle: .app)))
        }
        let km = Units.toKm(value, f.units)
        return km <= Limits.maxOdometer ? .success(km) : .failure(InputProblem(String(localized: "주행거리가 너무 큽니다.", bundle: .app)))
    }

    private func resolvedCost() -> Result<Int?, InputProblem> {
        if cost == initialCost, let record {
            return .success(record.cost)
        }
        guard !cost.trimmed.isEmpty else { return .success(nil) }
        guard let value = NumberInput.parse(cost), value >= 0 else {
            return .failure(InputProblem(String(localized: "비용을 숫자로 적어\u{00A0}주세요.", bundle: .app)))
        }
        let minor = Money.toMinor(value, currency)
        return minor <= Limits.maxAmount ? .success(minor) : .failure(InputProblem(String(localized: "비용이 너무 큽니다.", bundle: .app)))
    }

    private func save(jumpConfirmed: Bool = false) {
        guard let type else { return }
        errorMessage = nil
        let km: Int?
        let minor: Int?
        switch resolvedOdometer() {
        case let .success(value): km = value
        case let .failure(problem): errorMessage = problem.message; return
        }
        switch resolvedCost() {
        case let .success(value): minor = value
        case let .failure(problem): errorMessage = problem.message; return
        }
        if !jumpConfirmed, let km, OdometerCheck.looksBigJump(km, base: vehicle.odometer) {
            pendingJump = OdometerJump(from: vehicle.odometer, to: km)
            return
        }
        let day = DateOnly.string(from: date, timeZone: f.timeZone)
        let note = memo.nilIfBlank

        saving = true
        Task {
            defer { saving = false }
            do throws(APIError) {
                if let record {
                    var request = MaintenanceRecordUpdateRequest()
                    // 종류와 만든 종류는 한 짝으로
                    if type != TypeChoice(type: record.type, customTypeId: record.customTypeId) {
                        request.type = type.type
                        request.customTypeId = type.customTypeId
                    }
                    if day != record.serviceDate { request.serviceDate = day }
                    if note != record.description { request.description = note ?? "" }
                    if km != record.serviceOdometer {
                        if let km { request.serviceOdometer = km } else { request.clearServiceOdometer = true }
                    }
                    if minor != record.cost {
                        if let minor { request.cost = minor } else { request.clearCost = true }
                    }
                    _ = try await MaintenanceAPI.update(vehicle.id, record.id, request)
                } else {
                    let request = MaintenanceRecordRegisterRequest(
                        type: type.type, customTypeId: type.customTypeId, description: note, cost: minor, serviceOdometer: km, serviceDate: day
                    )
                    let id = UUID()
                    do throws(APIError) {
                        _ = try await MaintenanceAPI.register(vehicle.id, request, saveKey: id.uuidString)
                    } catch where error.isConnectionProblem && auth.user != nil {
                        // 답을 못 받은 요청도. 서버에 닿았어도 번호가 같아 두 건이 되지 않음
                        let customName = customOptions.first { $0.id == type.customTypeId }?.name
                        Outbox.shared.add(.maintenance(request, customName: customName), id: id, vehicle: vehicle, user: auth.user!)
                    }
                }
                dismiss()
                onSaved()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 정비 한 줄. 종류 + 금액, 아래에 날짜 · 그때 주행거리
struct MaintenanceRow: View {
    let record: MaintenanceRecordResponse
    var photoCount = 0
    @Environment(\.formatter) private var f

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            AdaptiveStack(alignment: .firstTextBaseline) {
                Text(ServiceType.name(of: record.type, custom: record.customTypeName))
                    .type(.body)
                    .foregroundStyle(Odo.strong)
                Spacer(minLength: 8)
                // 금액 없음은 기호 대신 글자로
                if let cost = record.cost {
                    Text(f.money(cost, currency: record.currency))
                        .type(.body)
                        .foregroundStyle(Odo.strong)
                } else {
                    Text("금액 미입력")
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                }
            }
            HStack(spacing: 8) {
                Text(([f.date(record.serviceDate)] + (record.serviceOdometer.map { [f.distance($0)] } ?? [])).joined(separator: " · "))
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                PhotoBadge(count: photoCount)
            }
            if let description = record.description {
                Text(description)
                    .type(.caption)
                    .foregroundStyle(Odo.foreground)
                    .lineLimit(2)
            }
        }
        .monospacedDigit()
        .accessibilityElement(children: .combine)
    }
}
