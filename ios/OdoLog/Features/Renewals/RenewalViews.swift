import SwiftUI

/// 차량 상세의 날짜로 돌아오는 일. 판정(지남·곧)과 남은 날은 서버
struct RenewalCard: View {
    let renewals: [RenewalResponse]
    /// 했음을 보내는 중인 일정 id. 그 행의 했음을 막음
    var completing: String? = nil
    let add: () -> Void
    let edit: (RenewalResponse) -> Void
    let complete: (RenewalResponse) -> Void
    let delete: (RenewalResponse) -> Void

    var body: some View {
        Card {
            CardHeader(title: "날짜로 돌아오는 일") {
                Button("일정 추가", systemImage: "plus", action: add)
                    .labelStyle(.iconOnly)
                    .buttonStyle(.glass(.small))
            }
            if renewals.isEmpty {
                Text("정기검사·보험 만기·자동차세처럼 마감이 있는 일을\u{00A0}적습니다.\n한 달 전부터 곧으로 알려\u{00A0}드립니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            } else {
                RowList(data: renewals) { renewal in
                    HStack(alignment: .center, spacing: 12) {
                        Button { edit(renewal) } label: { RenewalRow(renewal: renewal) }
                            .buttonStyle(.row)
                        // 했음은 행마다 보이게. 메뉴 안에만 두면 찾지 못함
                        Button("했음") { complete(renewal) }
                            .buttonStyle(.glass(.small))
                            .disabled(completing != nil)
                    }
                    .contextMenu {
                        Button("했음", systemImage: "checkmark") { complete(renewal) }
                            .disabled(completing != nil)
                        Button("수정", systemImage: "pencil") { edit(renewal) }
                        Button("삭제", systemImage: "trash", role: .destructive) { delete(renewal) }
                    }
                }
            }
        }
    }
}

/// 일정 한 줄
struct RenewalRow: View {
    let renewal: RenewalResponse
    @Environment(\.formatter) private var f

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Text(RenewalKind.title(kind: renewal.kind, name: renewal.name))
                    .type(.body)
                    .fontWeight(.medium)
                    .foregroundStyle(Odo.strong)
                StatusBadge(overdue: renewal.overdue, dueSoon: renewal.dueSoon)
            }
            Text(RenewalKind.remaining(renewal.remainingDays, f))
                .type(.caption)
                .fontWeight(renewal.overdue ? .medium : .regular)
                .foregroundStyle(renewal.overdue ? Odo.strong : Odo.foreground)
            Text("마감 \(f.date(renewal.dueDate)) · \(repeatText)")
                .type(.caption)
                .foregroundStyle(Odo.muted)
        }
        .monospacedDigit()
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private var repeatText: String {
        guard let months = renewal.repeatMonths else { return String(localized: "한 번", bundle: .app) }
        return String(localized: "\(f.count(months))개월마다", bundle: .app)
    }
}

/// 일정 등록·수정. 수정도 칸 넷을 통째로 보냄
struct RenewalFormView: View {
    let vehicle: VehicleResponse
    let renewal: RenewalResponse?
    let onSaved: () -> Void

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss

    @State private var kind: RenewalKind = .insurance
    @State private var name = ""
    @State private var date = Date()
    @State private var repeatText = "12"
    /// 반복 칸을 손댔으면 종류를 바꿔도 덮어쓰지 않음
    @State private var repeatTouched = false
    @State private var filled = false
    @State private var saving = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    Picker("종류", selection: $kind) {
                        ForEach(RenewalKind.allCases) { kind in
                            Label(kind.name, systemImage: kind.symbol).tag(kind)
                        }
                    }
                    .onChange(of: kind) { _, next in
                        if !repeatTouched { repeatText = next.defaultRepeat.map(String.init) ?? "" }
                    }
                    RecordDateField(title: "마감일", date: $date, initial: nil, yearsAhead: Limits.maxDueYearsAhead)
                }

                Section {
                    NamedTextField(title: kind == .other ? "이름" : "이름 (선택)", text: $name, prompt: "예: 리스 만기")
                        .onChange(of: name) { _, next in
                            if next.count > Limits.maxRenewalNameLength { name = String(next.prefix(Limits.maxRenewalNameLength)) }
                        }
                    NumberField(title: "반복", text: Binding(
                        get: { repeatText },
                        set: { repeatTouched = true; repeatText = $0 }
                    ), unit: String(localized: "개월", bundle: .app))
                } footer: {
                    Text("반복을 비우면 한 번뿐입니다. 했음을 누르면 이만큼\u{00A0}넘어갑니다.")
                }

                if let errorMessage {
                    Section { FormError(message: errorMessage) }
                }

                if let renewal {
                    DeleteSection(question: "이 일정을\u{00A0}지울까요?", busy: $saving) { () async throws(APIError) in
                        try await RenewalsAPI.delete(vehicle.id, renewal.id)
                    } onDeleted: {
                        dismiss()
                        onSaved()
                    }
                }
            }
            .navigationTitle(renewal == nil ? "일정 추가" : "일정 수정")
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
        guard let renewal else { return }
        repeatTouched = true
        kind = RenewalKind(rawValue: renewal.kind) ?? .other
        name = renewal.name ?? ""
        date = DateOnly.date(from: renewal.dueDate, timeZone: f.timeZone) ?? Date()
        repeatText = renewal.repeatMonths.map(String.init) ?? ""
    }

    private func save() {
        errorMessage = nil
        let cleanName = name.nilIfBlank
        if kind == .other && cleanName == nil {
            errorMessage = String(localized: "기타는 이름을 적어\u{00A0}주세요.", bundle: .app)
            return
        }
        var months: Int?
        if !repeatText.isEmpty {
            guard let value = Int(repeatText), value >= 1, value <= Limits.maxIntervalMonths else {
                errorMessage = String(localized: "반복은 1~\(Limits.maxIntervalMonths)개월로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            months = value
        }
        let request = RenewalRequest(kind: kind.rawValue, name: cleanName,
                                     dueDate: DateOnly.string(from: date, timeZone: f.timeZone), repeatMonths: months)

        saving = true
        Task {
            defer { saving = false }
            do throws(APIError) {
                if let renewal {
                    _ = try await RenewalsAPI.update(vehicle.id, renewal.id, request)
                } else {
                    _ = try await RenewalsAPI.register(vehicle.id, request)
                }
                dismiss()
                onSaved()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}
