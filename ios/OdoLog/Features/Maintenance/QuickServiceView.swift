import SwiftUI

/// 기억나는 최근 정비를 한 번에. 타던 차의 시작 단계(웹 QuickServiceForm)
/// 비용은 묻지 않음(대부분 기억 못 함). 날짜만으로 다음 정비가 계산됨
struct QuickServiceView: View {
    let vehicle: VehicleResponse
    /// 한 건이라도 저장된 채 닫힐 때. 중간에 실패해 닫아도 부모가 다시 읽게
    let onSaved: () -> Void

    /// 타던 차에서 가장 먼저 궁금한 것들. 전부 권장 주기가 있는 종류(웹과 같은 다섯)
    static let types: [ServiceType] = [.engineOil, .tire, .brakePad, .battery, .cabinFilter]

    enum Choice: Hashable {
        case unknown
        case monthsAgo(Int)
        case date
    }

    struct Row {
        var choice: Choice = .unknown
        /// choice 가 date 일 때만
        var date = Date()
        /// 화면 단위 문자열. 비우면 모름
        var odometer = ""
    }

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss

    @State private var rows: [ServiceType: Row] = Dictionary(uniqueKeysWithValues: QuickServiceView.types.map { ($0, Row()) })
    @State private var saving = false
    @State private var errorMessage: String?
    @State private var saveKeys = SaveKeys()
    @State private var pendingJump: OdometerJump?
    /// 앞선 시도까지 저장된 건수. 닫을 때 부모 재조회, 실패 문구에 누적으로 밝힘
    @State private var savedCount = 0

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    EmptyView()
                } footer: {
                    Text("마지막으로 언제 했는지\u{00A0}고르세요.\n기억나지 않는 항목은 그대로 두면\u{00A0}됩니다.")
                }

                ForEach(Self.types) { type in
                    section(type)
                }

                if let errorMessage {
                    Section { FormError(message: errorMessage) }
                }
            }
            .navigationTitle("기억나는 최근 정비")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("취소") { dismiss() }.disabled(saving)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장") { save() }.disabled(saving)
                }
            }
            .odometerJumpConfirm($pendingJump) { save(jumpConfirmed: true) }
            // 저장 중에 끌어내려 닫으면 남은 줄이 화면 없이 저장됨
            .interactiveDismissDisabled(saving)
            .onDisappear {
                if savedCount > 0 { onSaved() }
            }
        }
    }

    @ViewBuilder
    private func section(_ type: ServiceType) -> some View {
        let row = rows[type] ?? Row()
        Section {
            Picker(selection: choiceBinding(type)) {
                Text("모름").tag(Choice.unknown)
                ForEach([3, 6, 12], id: \.self) { months in
                    Text(monthsLabel(months)).tag(Choice.monthsAgo(months))
                }
                Text("날짜 지정").tag(Choice.date)
            } label: {
                Label(type.name, systemImage: type.symbol)
            }

            // 고른 뒤에만. 모르는 항목은 한 줄로 끝
            if row.choice != .unknown {
                if row.choice == .date {
                    RecordDateField(title: "정비한 날", date: dateBinding(type), initial: nil)
                } else {
                    // "몇 달 전" 이 실제로 언제인지
                    LabeledContent("정비한 날", value: f.date(dateString(row)))
                        .monospacedDigit()
                }
                NumberField(title: "그때 주행거리", text: odometerBinding(type), unit: f.units.distanceUnit, prompt: String(localized: "모름", bundle: .app))
            }
        }
    }

    private func monthsLabel(_ months: Int) -> String {
        months == 12
            ? String(localized: "1년 전", bundle: .app)
            : String(localized: "\(f.count(months))개월 전", bundle: .app)
    }

    private func choiceBinding(_ type: ServiceType) -> Binding<Choice> {
        Binding(get: { rows[type]?.choice ?? .unknown }, set: { rows[type]?.choice = $0 })
    }

    private func dateBinding(_ type: ServiceType) -> Binding<Date> {
        Binding(get: { rows[type]?.date ?? Date() }, set: { rows[type]?.date = $0 })
    }

    private func odometerBinding(_ type: ServiceType) -> Binding<String> {
        Binding(get: { rows[type]?.odometer ?? "" }, set: { rows[type]?.odometer = $0 })
    }

    /// 사용자 시간대의 오늘에서 몇 달 전. 달 끝은 그 달의 마지막 날로(8월 31일의 6개월 전은 2월 말)
    private func dateString(_ row: Row) -> String {
        switch row.choice {
        case .date:
            return DateOnly.string(from: row.date, timeZone: f.timeZone)
        case let .monthsAgo(months):
            let calendar = DateOnly.calendar(f.timeZone)
            let today = DateOnly.date(from: f.todayString, timeZone: f.timeZone) ?? Date()
            let past = calendar.date(byAdding: .month, value: -months, to: today) ?? today
            return DateOnly.string(from: past, timeZone: f.timeZone)
        case .unknown:
            return f.todayString
        }
    }

    private func save(jumpConfirmed: Bool = false) {
        errorMessage = nil

        let picked = Self.types.filter { rows[$0]?.choice != .unknown }
        guard !picked.isEmpty else {
            errorMessage = String(localized: "고른 항목이\u{00A0}없습니다.\n기억나는 것 하나만 골라도\u{00A0}됩니다.", bundle: .app)
            return
        }

        // 보내기 전에 전부 검사. 중간에 형식 오류로 멈추면 앞의 줄만 들어감
        var kms: [ServiceType: Int] = [:]
        for type in picked {
            let text = rows[type]?.odometer.trimmed ?? ""
            guard !text.isEmpty else { continue }
            guard let value = NumberInput.parse(text), value >= 0 else {
                errorMessage = String(localized: "주행거리를 숫자로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            let km = Units.toKm(value, f.units)
            guard km <= Limits.maxOdometer else {
                errorMessage = String(localized: "주행거리가 너무 큽니다.", bundle: .app)
                return
            }
            kms[type] = km
        }

        // 급증은 되돌리기 어려움. 가장 큰 값 하나로 한 번만 확인
        if !jumpConfirmed, let largest = kms.values.max(), OdometerCheck.looksBigJump(largest, base: vehicle.odometer) {
            pendingJump = OdometerJump(from: vehicle.odometer, to: largest)
            return
        }

        saving = true
        Task {
            defer { saving = false }
            do throws(APIError) {
                // 순서대로. 동시에 보내면 서버의 차량 주행거리 갱신이 서로 겹침
                for type in picked {
                    guard let row = rows[type] else { continue }
                    let request = MaintenanceRecordRegisterRequest(
                        type: type.rawValue,
                        description: nil,
                        cost: nil,
                        serviceOdometer: kms[type],
                        serviceDate: dateString(row)
                    )
                    // 실패한 줄을 그대로 다시 누르면 같은 번호
                    _ = try await MaintenanceAPI.register(vehicle.id, request, saveKey: saveKeys.key(for: request))
                    // 저장된 줄은 모름으로. 중간에 실패해 다시 눌러도 같은 기록이 두 번 들어가지 않게
                    rows[type] = Row()
                    savedCount += 1
                }
                dismiss()
            } catch {
                let reason = error.displayMessage
                // 저장된 줄이 있으면 밝힘. 안 그러면 아무것도 안 들어간 줄 알고 다시 적음
                errorMessage = savedCount > 0
                    ? String(localized: "\(f.count(savedCount))건은 저장했고 나머지는 저장하지\u{00A0}못했습니다.\n\(reason)", bundle: .app)
                    : reason
            }
        }
    }
}
