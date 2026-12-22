import SwiftUI

/// 내 정비 종류. 모든 차가 함께 쓰는 종류라 내 정보 아래
struct CustomServiceTypesView: View {
    @Environment(\.formatter) private var f

    @State private var types: [CustomServiceType] = []
    @State private var loaded = false
    @State private var error: APIError?
    @State private var editing: CustomServiceType?
    @State private var creating = false
    @State private var deleting: CustomServiceType?
    @State private var actionError: String?

    var body: some View {
        Group {
            if !loaded, let error {
                EmptyState(symbol: "exclamationmark.circle", title: String(localized: "정비 종류를 불러오지\u{00A0}못했습니다.", bundle: .app), message: error.displayMessage) {
                    Button("다시 시도") { Task { await reload() } }
                        .buttonStyle(.glass(.small))
                }
            } else if !loaded {
                ProgressView()
            } else if types.isEmpty {
                EmptyState(
                    symbol: "wrench.adjustable",
                    title: String(localized: "아직 만든 종류가\u{00A0}없습니다", bundle: .app),
                    message: String(localized: "목록에 없는 정비를 이름과 주기로 만들어 둡니다.\n모든 차에서 함께 쓰고, 다음 정비 시점에도\u{00A0}들어갑니다.", bundle: .app)
                )
            } else {
                OdoList {
                    Section {
                        ForEach(types) { type in
                            Button { editing = type } label: { row(type) }
                                .buttonStyle(.row)
                                .swipeActions {
                                    Button("삭제", role: .destructive) { deleting = type }
                                        .tint(Odo.destructiveFill)
                                }
                        }
                    } footer: {
                        Text("지워도 그 종류로 적은 기록은 기타로 남고, 이름은 메모로\u{00A0}옮깁니다.")
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Odo.background)
        .navigationTitle("내 정비 종류")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button("종류 추가", systemImage: "plus") { creating = true }
            }
        }
        .task { await reload() }
        .refreshable { await reload() }
        .sheet(item: $editing) { type in
            CustomServiceTypeForm(type: type) { Task { await reload() } }
        }
        .sheet(isPresented: $creating) {
            CustomServiceTypeForm(type: nil) { Task { await reload() } }
        }
        .confirmationDialog("이 정비 종류를\u{00A0}지울까요?", isPresented: Binding(presenting: $deleting), titleVisibility: .visible, presenting: deleting) { type in
            Button("삭제", role: .destructive) { delete(type) }
            Button("취소", role: .cancel) { deleting = nil }
        } message: { _ in
            Text("이 종류로 적은 기록은 지워지지 않고 기타로\u{00A0}남습니다.")
        }
        .alert("삭제하지 못했습니다", isPresented: Binding(presenting: $actionError)) {
            Button("확인") { actionError = nil }
        } message: {
            Text(actionError ?? "")
        }
    }

    private func row(_ type: CustomServiceType) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(type.name)
                .type(.body)
                .foregroundStyle(Odo.strong)
            Text(interval(type))
                .type(.caption)
                .foregroundStyle(Odo.muted)
        }
        .monospacedDigit()
        .accessibilityElement(children: .combine)
    }

    /// "40,000 km · 12개월마다"
    private func interval(_ type: CustomServiceType) -> String {
        var parts: [String] = []
        if let km = type.intervalKm { parts.append(f.distance(km)) }
        if let months = type.intervalMonths { parts.append(String(localized: "\(f.count(months))개월", bundle: .app)) }
        return String(localized: "\(parts.joined(separator: " · "))마다", bundle: .app)
    }

    private func reload() async {
        do throws(APIError) {
            types = try await ServiceTypesAPI.list()
            loaded = true
            error = nil
        } catch {
            if case .cancelled = error { return }
            self.error = error
        }
    }

    private func delete(_ type: CustomServiceType) {
        deleting = nil
        Task {
            do throws(APIError) {
                try await ServiceTypesAPI.delete(type.id)
                types.removeAll { $0.id == type.id }
            } catch {
                actionError = error.displayMessage
            }
        }
    }
}

/// 등록·수정 공용. 칸 셋을 늘 함께(전체 교체). 손대지 않은 거리 칸은 저장값(km) 그대로
private struct CustomServiceTypeForm: View {
    let type: CustomServiceType?
    let onSaved: () -> Void

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var km = ""
    @State private var months = ""
    @State private var initialKm = ""
    @State private var filled = false
    @State private var saving = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    NamedTextField(title: "이름", text: $name, prompt: "예: 블랙박스 점검")
                        .onChange(of: name) { _, next in
                            if next.count > Limits.maxServiceTypeNameLength { name = String(next.prefix(Limits.maxServiceTypeNameLength)) }
                        }
                }

                Section {
                    NumberField(title: "거리", text: $km, unit: f.units.distanceUnit)
                    NumberField(title: "기간", text: $months, unit: String(localized: "개월", bundle: .app))
                } header: {
                    Text("주기")
                } footer: {
                    VStack(alignment: .leading) {
                        Text("둘 중 하나 이상 적습니다.\n먼저 오는 쪽이 다음\u{00A0}정비입니다.")
                        FormError(message: errorMessage)
                    }
                }
            }
            .navigationTitle(type == nil ? "종류 추가" : "종류 수정")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("취소") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장", action: save).disabled(saving)
                }
            }
            .onAppear(perform: fill)
        }
        .presentationDetents([.medium, .large])
    }

    private func fill() {
        guard !filled else { return }
        filled = true
        guard let type else { return }
        name = type.name
        km = type.intervalKm.map { NumberInput.text(Units.fromKm(Double($0), f.units), digits: 0) } ?? ""
        months = type.intervalMonths.map(String.init) ?? ""
        initialKm = km
    }

    private func save() {
        errorMessage = nil
        guard let cleanName = name.nilIfBlank else {
            errorMessage = String(localized: "이름을 적어\u{00A0}주세요.", bundle: .app)
            return
        }
        guard !km.trimmed.isEmpty || !months.trimmed.isEmpty else {
            errorMessage = String(localized: "주기를 주행거리나 개월 중 하나 이상 적어\u{00A0}주세요.", bundle: .app)
            return
        }
        var intervalKm: Int?
        if km == initialKm, let type {
            intervalKm = type.intervalKm
        } else if !km.trimmed.isEmpty {
            guard let value = NumberInput.parse(km), value > 0 else {
                errorMessage = String(localized: "거리를 숫자로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            let converted = Units.toKm(value, f.units)
            guard converted >= 1, converted <= Limits.maxIntervalKm else {
                errorMessage = String(localized: "거리가 너무 큽니다.", bundle: .app)
                return
            }
            intervalKm = converted
        }
        var intervalMonths: Int?
        if !months.trimmed.isEmpty {
            guard let value = Int(months.trimmed), value >= 1, value <= Limits.maxIntervalMonths else {
                errorMessage = String(localized: "기간은 1~\(Limits.maxIntervalMonths)개월로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            intervalMonths = value
        }
        let request = CustomServiceTypeRequest(name: cleanName, intervalKm: intervalKm, intervalMonths: intervalMonths)

        saving = true
        Task {
            defer { saving = false }
            do throws(APIError) {
                if let type {
                    _ = try await ServiceTypesAPI.update(type.id, request)
                } else {
                    _ = try await ServiceTypesAPI.create(request)
                }
                dismiss()
                onSaved()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}
