import SwiftUI

/// 지출 등록·수정. 주행거리와 무관해 차량 값을 건드리지 않음
struct ExpenseFormView: View {
    let vehicle: VehicleResponse
    let record: ExpenseResponse?
    let onSaved: () -> Void

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss
    @Environment(AuthStore.self) private var auth

    @State private var category: ExpenseCategory = .insurance
    @State private var date = Date()
    @State private var amount = ""
    @State private var memo = ""
    @State private var initialAmount = ""
    @State private var filled = false
    @State private var saving = false
    @State private var errorMessage: String?

    /// 수정은 기록의 통화 그대로(서버도 바꾸지 않음), 등록은 차 주인의 통화
    private var currency: String { record?.currency ?? vehicle.currency ?? f.currency }

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    Picker("종류", selection: $category) {
                        ForEach(ExpenseCategory.allCases) { category in
                            Label(category.name, systemImage: category.symbol).tag(category)
                        }
                    }
                    RecordDateField(title: "날짜", date: $date, initial: record.flatMap { DateOnly.date(from: $0.expenseDate, timeZone: f.timeZone) })
                    NumberField(title: "금액", text: $amount, unit: currency, decimal: Money.fractionDigits(currency) > 0)
                }

                Section("메모") {
                    TextField("예: 보험사, 주차장 이름", text: $memo, axis: .vertical)
                }

                // 사진은 기록 id 가 있어야 붙음. 등록 폼에서는 안내만
                if let record {
                    RecordPhotosSection(vehicleId: vehicle.id, target: .expense, recordId: record.id)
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
                    DeleteSection(question: "이 지출 기록을\u{00A0}삭제할까요?", busy: $saving) { () async throws(APIError) in
                        try await ExpensesAPI.delete(vehicle.id, record.id)
                    } onDeleted: {
                        dismiss()
                        onSaved()
                    }
                }
            }
            .navigationTitle(record == nil ? "지출 기록" : "지출 기록 수정")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("취소") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장") { save() }.disabled(saving)
                }
            }
            .onAppear(perform: fill)
        }
    }

    private func fill() {
        guard !filled else { return }
        filled = true
        guard let record else { return }
        category = ExpenseCategory(rawValue: record.category) ?? .other
        date = DateOnly.date(from: record.expenseDate, timeZone: f.timeZone) ?? Date()
        amount = NumberInput.text(Money.fromMinor(record.amount, record.currency), digits: Money.fractionDigits(record.currency))
        memo = record.memo ?? ""
        initialAmount = amount
    }

    private func save() {
        errorMessage = nil

        // 손대지 않은 칸은 저장값 그대로(환산 왕복 오차 방지)
        let minor: Int
        if let record, amount == initialAmount {
            minor = record.amount
        } else {
            guard let value = NumberInput.parse(amount), value >= 0 else {
                errorMessage = String(localized: "금액을 숫자로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            minor = Money.toMinor(value, currency)
            guard minor <= Limits.maxAmount else {
                errorMessage = String(localized: "금액이 너무 큽니다.", bundle: .app)
                return
            }
        }
        let day = DateOnly.string(from: date, timeZone: f.timeZone)
        let note = memo.nilIfBlank

        saving = true
        Task {
            defer { saving = false }
            do throws(APIError) {
                if let record {
                    var request = ExpenseUpdateRequest()
                    if category.rawValue != record.category { request.category = category.rawValue }
                    if minor != record.amount { request.amount = minor }
                    if day != record.expenseDate { request.expenseDate = day }
                    if note != record.memo { request.memo = note ?? "" }
                    _ = try await ExpensesAPI.update(vehicle.id, record.id, request)
                } else {
                    let request = ExpenseRegisterRequest(category: category.rawValue, amount: minor, expenseDate: day, memo: note)
                    let id = UUID()
                    do throws(APIError) {
                        _ = try await ExpensesAPI.register(vehicle.id, request, saveKey: id.uuidString)
                    } catch where error.isConnectionProblem && auth.user != nil {
                        // 답을 못 받은 요청도. 서버에 닿았어도 번호가 같아 두 건이 되지 않음
                        Outbox.shared.add(.expense(request), id: id, vehicle: vehicle, user: auth.user!)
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

/// 지출 한 줄
struct ExpenseRow: View {
    let record: ExpenseResponse
    var photoCount = 0
    @Environment(\.formatter) private var f

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            AdaptiveStack(alignment: .firstTextBaseline) {
                Text(ExpenseCategory.name(of: record.category))
                    .type(.body)
                    .foregroundStyle(Odo.strong)
                Spacer(minLength: 8)
                Text(f.money(record.amount, currency: record.currency))
                    .type(.body)
                    .foregroundStyle(Odo.strong)
            }
            HStack(spacing: 8) {
                Text(f.date(record.expenseDate))
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                PhotoBadge(count: photoCount)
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
}
