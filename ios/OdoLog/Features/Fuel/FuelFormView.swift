import SwiftUI

/// 주유·충전 기록 등록·수정. 양·금액은 모르면 비움. 에너지는 만든 뒤 바뀌지 않음
struct FuelFormView: View {
    let vehicle: VehicleResponse
    let record: FuelRecordResponse?
    let onSaved: () -> Void

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss
    @Environment(AuthStore.self) private var auth

    @State private var date = Date()
    @State private var odometer = ""
    /// 양·금액·단가. 둘을 적으면 나머지 한 칸을 계산
    @State private var cells = PriceCells()
    @State private var fullTank = true
    /// FUEL · ELECTRIC. 새 기록은 동력의 기본(전기차는 충전)
    @State private var energy = "FUEL"
    @State private var memo = ""
    /// 새 기록은 차량의 유종에서 시작
    @State private var fuelType: String?
    @State private var initial = (odometer: "", liters: "", cost: "")
    @State private var filled = false
    @State private var saving = false
    @State private var errorMessage: String?
    @State private var pendingJump: OdometerJump?

    private var currency: String {
        if let record, record.totalCost != nil { return record.currency }
        // 새 기록은 차 주인의 통화(공유받은 차)
        return vehicle.currency ?? f.currency
    }

    private var isCharge: Bool { energy == "ELECTRIC" }
    private var liters: String { cells.volume }
    private var cost: String { cells.cost }
    private var amountUnit: String { isCharge ? "kWh" : f.units.volumeUnit }

    private func cell(_ cell: PriceCells.Cell) -> Binding<String> {
        Binding(get: { cells[cell] }, set: { cells.edit(cell, $0, digits: .init(currency: currency, isCharge: isCharge)) })
    }

    var body: some View {
        NavigationStack {
            OdoForm {
                // 플러그인의 새 기록만 고름. 고친 기록은 양의 단위가 뒤바뀌어 못 바꿈
                if record == nil, vehicle.isPlugIn {
                    Section {
                        Picker("기록", selection: $energy) {
                            Text("주유").tag("FUEL")
                            Text("충전").tag("ELECTRIC")
                        }
                        .pickerStyle(.segmented)
                    }
                }

                Section {
                    RecordDateField(title: isCharge ? "충전한 날" : "주유한 날", date: $date, initial: record.flatMap { DateOnly.date(from: $0.fueledAt, timeZone: f.timeZone) })
                    NumberField(title: "주행거리", text: $odometer, unit: f.units.distanceUnit)
                }

                Section {
                    if !isCharge { FuelTypePicker(selection: $fuelType) }
                    NumberField(title: isCharge ? "충전량" : "주유량", text: cell(.volume), unit: amountUnit, decimal: true, prompt: String(localized: "모름", bundle: .app))
                    NumberField(title: "결제 금액", text: cell(.cost), unit: currency, decimal: Money.fractionDigits(currency) > 0, prompt: String(localized: "모름", bundle: .app))
                    NumberField(title: "\(amountUnit)당 단가", text: cell(.price), unit: currency, decimal: true, prompt: String(localized: "모름", bundle: .app))
                } footer: {
                    Text("양·금액·단가 중 둘을 적으면 나머지를\u{00A0}계산합니다.\n단가는 저장하지\u{00A0}않습니다.")
                }

                Section {
                    Toggle(isCharge ? "완충" : "가득 채움", isOn: $fullTank)
                } footer: {
                    if isCharge {
                        Text("전비는 완충에서 다음 완충까지로\u{00A0}계산합니다.\n덜 채운 양은 다음 완충 구간에\u{00A0}합칩니다.")
                    } else {
                        Text("연비는 가득 채운 주유에서 다음 가득 채운 주유까지로\u{00A0}계산합니다.\n덜 채운 양은 다음 가득 주유 구간에\u{00A0}합칩니다.")
                    }
                }

                Section("메모") {
                    TextField(isCharge ? "예: 급속 충전소" : "예: 셀프 주유소", text: $memo, axis: .vertical)
                }

                // 사진은 기록 id 가 있어야 붙음. 등록 폼에서는 안내만
                if let record {
                    RecordPhotosSection(vehicleId: vehicle.id, target: .fuel, recordId: record.id)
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
                    DeleteSection(question: isCharge ? "이 충전 기록을\u{00A0}삭제할까요?" : "이 주유 기록을\u{00A0}삭제할까요?",
                                  message: isCharge
                                      ? "지운 기록의 충전량이 함께 사라져 다음 기록의 전비가 실제보다 높게\u{00A0}나옵니다."
                                      : "지운 기록의 주유량이 함께 사라져 다음 기록의 연비가 실제보다 높게\u{00A0}나옵니다.",
                                  busy: $saving) { () async throws(APIError) in
                        try await FuelAPI.delete(vehicle.id, record.id)
                    } onDeleted: {
                        dismiss()
                        onSaved()
                    }
                }
            }
            .navigationTitle(isCharge ? (record == nil ? "충전 기록" : "충전 기록 수정") : (record == nil ? "주유 기록" : "주유 기록 수정"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("취소") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장") { save() }.disabled(saving)
                }
            }
            .odometerJumpConfirm($pendingJump) { save(jumpConfirmed: true) }
            .onAppear(perform: fill)
        }
    }

    private func fill() {
        guard !filled else { return }
        filled = true
        if let record {
            energy = record.isCharge ? "ELECTRIC" : "FUEL"
            date = DateOnly.date(from: record.fueledAt, timeZone: f.timeZone) ?? Date()
            odometer = NumberInput.text(Units.fromKm(Double(record.odometer), f.units), digits: 0)
            let digits = PriceCells.Digits(currency: currency, isCharge: record.isCharge)
            cells.edit(.volume, record.isCharge
                ? record.kwh.map { NumberInput.text($0, digits: 2) } ?? ""
                : record.liters.map { NumberInput.text(Units.fromLiters($0, f.units), digits: 2) } ?? "", digits: digits)
            cells.edit(.cost, record.totalCost.map { NumberInput.text(Money.fromMinor($0, record.currency), digits: Money.fractionDigits(record.currency)) } ?? "", digits: digits)
            fullTank = record.fullTank
            memo = record.memo ?? ""
            fuelType = record.fuelType
        } else {
            energy = vehicle.isElectric ? "ELECTRIC" : "FUEL"
            fuelType = vehicle.fuelType
            odometer = NumberInput.text(Units.fromKm(Double(vehicle.odometer), f.units), digits: 0)
        }
        initial = (odometer, liters, cost)
    }

    private func save(jumpConfirmed: Bool = false) {
        errorMessage = nil

        // 손대지 않은 칸은 저장값 그대로(단위 왕복 오차 방지)
        let km: Int
        if odometer == initial.odometer {
            km = record?.odometer ?? vehicle.odometer
        } else {
            guard let value = NumberInput.parse(odometer), value >= 0 else {
                errorMessage = String(localized: "주행거리를 숫자로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            km = Units.toKm(value, f.units)
        }
        guard km <= Limits.maxOdometer else {
            errorMessage = String(localized: "주행거리가 너무 큽니다.", bundle: .app)
            return
        }

        // 양(주유 L, 충전 kWh). kWh 는 단위 체계와 무관해 소수 둘째 자리로만
        var litersValue: Double?
        if liters == initial.liters, let record {
            litersValue = record.amount
        } else if !liters.trimmed.isEmpty {
            guard let value = NumberInput.parse(liters), value > 0 else {
                errorMessage = isCharge
                    ? String(localized: "충전량은 0보다 큰 숫자로 적어\u{00A0}주세요.", bundle: .app)
                    : String(localized: "주유량은 0보다 큰 숫자로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            litersValue = isCharge ? (value * 100).rounded() / 100 : Units.toLiters(value, f.units)
            guard litersValue! <= (isCharge ? Limits.maxKwh : Limits.maxLiters) else {
                errorMessage = isCharge
                    ? String(localized: "충전량이 너무 큽니다.", bundle: .app)
                    : String(localized: "주유량이 너무 큽니다.", bundle: .app)
                return
            }
        }

        var costValue: Int?
        if cost == initial.cost, let record {
            costValue = record.totalCost
        } else if !cost.trimmed.isEmpty {
            guard let value = NumberInput.parse(cost), value > 0 else {
                errorMessage = String(localized: "금액은 0보다 큰 숫자로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            costValue = Money.toMinor(value, currency)
            guard costValue! <= Limits.maxAmount else {
                errorMessage = String(localized: "금액이 너무 큽니다.", bundle: .app)
                return
            }
        }

        if !jumpConfirmed, OdometerCheck.looksBigJump(km, base: vehicle.odometer) {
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
                    var request = FuelRecordUpdateRequest()
                    if day != record.fueledAt { request.fueledAt = day }
                    if km != record.odometer { request.odometer = km }
                    if litersValue != record.amount {
                        if record.isCharge {
                            if let litersValue { request.kwh = litersValue } else { request.clearKwh = true }
                        } else {
                            if let litersValue { request.liters = litersValue } else { request.clearLiters = true }
                        }
                    }
                    if costValue != record.totalCost {
                        if let costValue { request.totalCost = costValue } else { request.clearTotalCost = true }
                    }
                    if note != record.memo { request.memo = note ?? "" }
                    if fullTank != record.fullTank { request.fullTank = fullTank }
                    if !record.isCharge, fuelType != record.fuelType {
                        if let fuelType { request.fuelType = fuelType } else { request.clearFuelType = true }
                    }
                    _ = try await FuelAPI.update(vehicle.id, record.id, request)
                } else {
                    let request = FuelRecordRegisterRequest(
                        fueledAt: day, odometer: km, energy: energy,
                        liters: isCharge ? nil : litersValue, kwh: isCharge ? litersValue : nil,
                        totalCost: costValue, memo: note, fullTank: fullTank,
                        fuelType: isCharge ? nil : fuelType
                    )
                    let id = UUID()
                    do throws(APIError) {
                        _ = try await FuelAPI.register(vehicle.id, request, saveKey: id.uuidString)
                    } catch where error.isConnectionProblem && auth.user != nil {
                        // 답을 못 받은 요청도. 서버에 닿았어도 번호가 같아 두 건이 되지 않음
                        Outbox.shared.add(.fuel(request), id: id, vehicle: vehicle, user: auth.user!)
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

/// 주유 한 줄. 안내는 서버가 판정한 것만(화면이 짐작하지 않음)
struct FuelRow: View {
    let record: FuelRecordResponse
    var photoCount = 0
    @Environment(\.formatter) private var f

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            AdaptiveStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(f.date(record.fueledAt))
                    .type(.body)
                    .foregroundStyle(Odo.strong)
                if record.resetPoint {
                    Tag(text: record.isCharge ? String(localized: "전비 기준점", bundle: .app) : String(localized: "연비 기준점", bundle: .app), symbol: "flag")
                }
                if record.efficiencySuspicious {
                    Tag(text: String(localized: "확인 필요", bundle: .app), emphasized: true)
                }
                if record.missingRecordSuspected {
                    Tag(text: String(localized: "기록 빠짐?", bundle: .app))
                }
                Spacer(minLength: 8)
                if let efficiency = record.efficiency {
                    Text(record.isCharge ? f.electricEfficiency(efficiency, digits: 2) : f.efficiency(efficiency, digits: 2))
                        .type(.body)
                        .fontWeight(.medium)
                        .foregroundStyle(Odo.strong)
                }
            }
            HStack(spacing: 8) {
                Text(facts)
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                PhotoBadge(count: photoCount)
            }
            ForEach(notes, id: \.self) { line in
                Text(line)
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let memo = record.memo {
                Text(memo)
                    .type(.caption)
                    .foregroundStyle(Odo.foreground)
                    .lineLimit(2)
            }
        }
        .monospacedDigit()
        .accessibilityElement(children: .combine)
    }

    /// 주행거리 · 양 · 금액 · 구간 거리
    private var facts: String {
        var parts = [f.distance(record.odometer)]
        if record.isCharge {
            parts.append(record.kwh.map(f.kwh) ?? String(localized: "충전량 없음", bundle: .app))
        } else {
            parts.append(record.liters.map(f.liters) ?? String(localized: "주유량 없음", bundle: .app))
        }
        if let fuelType = record.fuelType { parts.append(FuelType.label(fuelType)) }
        if let cost = record.totalCost { parts.append(f.money(cost, currency: record.currency)) }
        if let distance = record.distance { parts.append("+" + f.distance(distance)) }
        return parts.joined(separator: " · ")
    }

    private var notes: [String] {
        var list: [String] = []
        let charge = record.isCharge
        if !record.fullTank {
            list.append(charge
                ? String(localized: "완충하지 않음 · 다음 완충의 전비에 합산", bundle: .app)
                : String(localized: "가득 채우지 않음 · 다음 가득 주유의 연비에 합산", bundle: .app))
        }
        switch record.efficiencyGap {
        case "START_NOT_FULL":
            list.append(charge
                ? String(localized: "앞 충전을 완충했는지 몰라 · 전비 계산 안 됨", bundle: .app)
                : String(localized: "앞 주유를 가득 채웠는지 몰라 · 연비 계산 안 됨", bundle: .app))
        case "LITERS_UNKNOWN":
            list.append(charge
                ? String(localized: "구간에 충전량을 모르는 기록이 있어 · 전비 계산 안 됨", bundle: .app)
                : String(localized: "구간에 주유량을 모르는 기록이 있어 · 연비 계산 안 됨", bundle: .app))
        default:
            break
        }
        if record.dateBeforePrevious {
            list.append(String(localized: "주행거리는 아래 기록보다 큰데 날짜가 더\u{00A0}이릅니다.\n날짜나 주행거리를 확인해\u{00A0}주세요.", bundle: .app))
        }
        return list
    }
}
