import SwiftUI

/// 다음 정비 시점 카드. 지난 것과 곧 할 것이 위(서버 정렬)
struct NextServiceCard: View {
    let services: [NextServiceResponse]
    /// nil 이면 주기를 못 바꿈(공유받은 차)
    let editInterval: ((NextServiceResponse) -> Void)?

    var body: some View {
        Card(
            title: "다음 정비 시점",
            description: editInterval == nil
                ? "종류별 권장 주기와 마지막 정비로\u{00A0}계산합니다."
                : "종류별 권장 주기와 마지막 정비로\u{00A0}계산합니다.\n줄을 누르면 이 차의 주기를\u{00A0}바꿉니다."
        ) {
            if services.isEmpty {
                Text("아직 계산할 이력이\u{00A0}없습니다.\n정비 이력을 등록하면 그 종류의 권장 주기로 다음 시점을 알려\u{00A0}드립니다.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            } else {
                RowList(data: services) { service in
                    // 만든 종류의 주기는 내 정보에서(모든 차 공통). 차량별 덮어쓰기 없음
                    if service.customTypeId == nil, let editInterval {
                        Button { editInterval(service) } label: { NextServiceRow(service: service) }
                            .buttonStyle(.row)
                    } else {
                        NextServiceRow(service: service)
                    }
                }
            }
        }
    }
}

/// 다음 정비 한 줄. 판정(지남·곧)은 서버 NextService
struct NextServiceRow: View {
    let service: NextServiceResponse
    @Environment(\.formatter) private var f

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    Text(service.name)
                        .type(.body)
                        .fontWeight(.medium)
                        .foregroundStyle(Odo.strong)
                    StatusBadge(overdue: service.overdue, dueSoon: service.dueSoon)
                    if service.customized {
                        Tag(text: String(localized: "주기 변경됨", bundle: .app))
                    }
                }
                Text(next)
                    .type(.caption)
                    .fontWeight(service.overdue ? .medium : .regular)
                    .foregroundStyle(service.overdue ? Odo.strong : Odo.foreground)
                // 남은(지난) 양. 홈과 같은 문구
                let remaining = f.remaining(overdue: service.overdue, km: service.remainingKm, days: service.remainingDays)
                if !remaining.isEmpty {
                    Text(remaining)
                        .type(.caption)
                        .fontWeight(service.overdue ? .medium : .regular)
                        .foregroundStyle(service.overdue ? Odo.strong : Odo.muted)
                }
                // 예상은 판정이 아니라 보조 글자
                if let estimated = service.estimatedServiceDate {
                    Text("예상 \(f.date(estimated))")
                        .type(.caption)
                        .foregroundStyle(Odo.muted)
                }
                Text("마지막 \(f.date(service.lastServiceDate))\(service.lastServiceOdometer.map { " · " + f.distance($0) } ?? "")")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
            }
            .monospacedDigit()
            Spacer(minLength: 8)
            if service.customTypeId == nil {
                Image(systemName: "slider.horizontal.3")
                    .font(.footnote)
                    .foregroundStyle(Odo.faint)
                    .accessibilityHidden(true)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint(service.customTypeId == nil ? Text("정비 주기 바꾸기") : Text("주기는 내 정보의 내 정비 종류에서\u{00A0}바꿉니다."))
    }

    private var next: String {
        var parts: [String] = []
        if let km = service.nextServiceOdometer { parts.append(f.distance(km)) }
        if let date = service.nextServiceDate { parts.append(f.date(date)) }
        guard !parts.isEmpty else { return String(localized: "권장 주기 없음", bundle: .app) }
        return String(localized: "다음 \(parts.joined(separator: String(localized: " 또는 ", bundle: .app)))", bundle: .app)
    }
}

/// 차량별 정비 주기. 비운 칸은 기본값
struct IntervalSheet: View {
    let vehicleId: String
    let service: NextServiceResponse
    let onSaved: () -> Void

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss

    @State private var km = ""
    @State private var months = ""
    @State private var initialKm = ""
    @State private var saving = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    NumberField(title: "거리", text: $km, unit: f.units.distanceUnit, prompt: service.defaultIntervalKm.map { NumberInput.text(Units.fromKm(Double($0), f.units), digits: 0) } ?? "—")
                    NumberField(title: "기간", text: $months, unit: String(localized: "개월", bundle: .app), prompt: service.defaultIntervalMonths.map(String.init) ?? "—")
                } header: {
                    Text(ServiceType.name(of: service.type))
                } footer: {
                    VStack(alignment: .leading) {
                        Text("비워 두면 기본 주기를\u{00A0}씁니다.\n둘 중 먼저 닿는 쪽이\u{00A0}기준입니다.")
                        FormError(message: errorMessage)
                    }
                }

                if service.customized {
                    Section {
                        Button("기본 주기로 되돌리기") { save(km: nil, months: nil) }
                    }
                }
            }
            .navigationTitle("정비 주기")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("취소") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장", action: submit).disabled(saving)
                }
            }
            .onAppear {
                km = service.customIntervalKm.map { NumberInput.text(Units.fromKm(Double($0), f.units), digits: 0) } ?? ""
                months = service.customIntervalMonths.map(String.init) ?? ""
                initialKm = km
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func submit() {
        errorMessage = nil
        var kmValue: Int?
        if km == initialKm {
            kmValue = service.customIntervalKm
        } else if !km.trimmed.isEmpty {
            guard let value = NumberInput.parse(km), value > 0 else {
                errorMessage = String(localized: "거리를 숫자로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            kmValue = Units.toKm(value, f.units)
        }
        var monthValue: Int?
        if !months.trimmed.isEmpty {
            guard let value = Int(months.trimmed), value > 0 else {
                errorMessage = String(localized: "기간을 개월 수로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            monthValue = value
        }
        if let kmValue, kmValue > Limits.maxIntervalKm {
            errorMessage = String(localized: "거리 주기가 너무\u{00A0}깁니다.", bundle: .app)
            return
        }
        if let monthValue, monthValue > Limits.maxIntervalMonths {
            errorMessage = String(localized: "기간 주기가 너무\u{00A0}깁니다.", bundle: .app)
            return
        }
        save(km: kmValue, months: monthValue)
    }

    private func save(km: Int?, months: Int?) {
        saving = true
        Task {
            defer { saving = false }
            do throws(APIError) {
                try await MaintenanceAPI.changeInterval(vehicleId, type: service.type, .init(intervalKm: km, intervalMonths: months))
                dismiss()
                onSaved()
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}
