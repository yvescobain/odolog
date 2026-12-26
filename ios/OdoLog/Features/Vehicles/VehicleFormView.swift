import SwiftUI

/// 차량 등록·정보 수정. 주행거리는 등록 때만(수정은 전용 화면)
struct VehicleFormView: View {
    enum Mode {
        case register
        case edit(VehicleResponse)
    }

    let mode: Mode
    let onSaved: (VehicleResponse) -> Void

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss

    @State private var plate = ""
    @State private var manufacturer = ""
    @State private var modelName = ""
    @State private var year = ""
    @State private var odometer = ""
    /// 색 이름 또는 직접 고른 #RRGGBB
    @State private var color: String?
    @State private var powertrain = "COMBUSTION"
    @State private var fuelType: String?
    /// 직접 고른 차 종류. nil 이면 모델명으로 짐작
    @State private var bodyType: String?
    @State private var saving = false
    @State private var errorMessage: String?

    private var original: VehicleResponse? {
        if case let .edit(vehicle) = mode { return vehicle }
        return nil
    }

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    NamedTextField(title: "차량 번호", text: $plate, prompt: "예: 12가 3456")
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                    NamedTextField(title: "제조사", text: $manufacturer, prompt: "예: 현대")
                    NamedTextField(title: "모델명", text: $modelName, prompt: "예: 아반떼")
                    NumberField(title: "연식", text: $year, prompt: "2020")
                }

                // 모델명 바로 아래. 적거나 종류·색을 고르면 바뀌는 것이 보이게 셋을 붙여 둠
                Section {
                    carPreview
                    Picker("차 종류", selection: $bodyType) {
                        Text(verbatim: BodyType.autoLabel(guess)).tag(String?.none)
                        ForEach(BodyTypeGuess.all, id: \.self) { name in
                            Text(verbatim: BodyType.label(name)).tag(String?.some(name))
                        }
                    }
                } footer: {
                    Text("차 그림의\u{00A0}모양입니다.\n자동이면 모델명을 보고\u{00A0}고릅니다.")
                }

                Section {
                    PaintPicker(selection: $color)
                        .listRowInsets(EdgeInsets(top: 14, leading: 16, bottom: 14, trailing: 16))
                } header: {
                    Text("차 색")
                }

                Section {
                    Picker("동력", selection: $powertrain) {
                        ForEach(Powertrain.all, id: \.self) { name in
                            Text(verbatim: Powertrain.label(name)).tag(name)
                        }
                    }
                    if powertrain != "ELECTRIC" {
                        FuelTypePicker(selection: $fuelType)
                    }
                } footer: {
                    Text("전기차는 충전, 플러그인 하이브리드는 주유와 충전을 함께\u{00A0}적습니다.\n일반 하이브리드는 연료입니다.")
                }

                if original == nil {
                    Section {
                        NumberField(title: "지금 주행거리", text: $odometer, unit: f.units.distanceUnit, prompt: "0")
                    } footer: {
                        Text("타던 차라면 계기판에 적힌 값을 그대로\u{00A0}넣으세요.\n0부터 시작하지 않아도\u{00A0}됩니다.")
                    }
                }

                if let errorMessage {
                    Section { FormError(message: errorMessage) }
                }
            }
            .navigationTitle(original == nil ? "차량 등록" : "차량 정보 수정")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("취소") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장", action: save)
                        .disabled(saving)
                }
            }
            .onAppear(perform: fill)
        }
    }

    private var guess: String? { BodyTypeGuess.shared(modelName, manufacturer: manufacturer) }

    /// 적는 동안 차가 나타나도 아래 칸이 밀리지 않게 자리를 미리 잡음
    private var carPreview: some View {
        Group {
            if let shown = bodyType ?? guess {
                CarStage(bodyType: shown, color: color, height: 200)
            } else {
                Text(modelName.trimmed.isEmpty ? "모델명을 적으면 차가\u{00A0}나타납니다." : "모델명으로는 어떤 차인지 알 수\u{00A0}없습니다.\n아래에서 차 종류를 골라\u{00A0}주세요.")
                    .type(.caption)
                    .foregroundStyle(Odo.muted)
                    .multilineTextAlignment(.center)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 200)
    }

    private func fill() {
        guard let vehicle = original, plate.isEmpty else { return }
        plate = vehicle.plateNumber
        manufacturer = vehicle.manufacturer
        modelName = vehicle.modelName
        year = vehicle.modelYear.map(String.init) ?? ""
        color = vehicle.paint
        powertrain = vehicle.powertrain ?? "COMBUSTION"
        fuelType = vehicle.fuelType
        bodyType = BodyType.known(vehicle.bodyType)
    }

    private func validate() -> (year: Int?, km: Int)? {
        guard !plate.trimmed.isEmpty, !manufacturer.trimmed.isEmpty, !modelName.trimmed.isEmpty else {
            errorMessage = String(localized: "차량 번호·제조사·모델명을 모두 적어\u{00A0}주세요.", bundle: .app)
            return nil
        }
        // 수정에서 빈 칸은 그대로 둠(연식 없는 옛 차량). 서버는 연식을 지우지 않음
        let year: Int? = Int(self.year.trimmed)
        let blankEdit = original != nil && self.year.trimmed.isEmpty
        if !blankEdit {
            guard let year, (1900...2100).contains(year) else {
                errorMessage = String(localized: "연식은 1900~2100 사이의 연도로 적어\u{00A0}주세요.", bundle: .app)
                return nil
            }
        }
        if original != nil {
            return (year, 0)
        }
        guard let value = NumberInput.parse(odometer), value >= 0 else {
            errorMessage = String(localized: "주행거리를 숫자로 적어\u{00A0}주세요.", bundle: .app)
            return nil
        }
        let km = Units.toKm(value, f.units)
        guard km <= Limits.maxOdometer else {
            errorMessage = String(localized: "주행거리가 너무 큽니다.", bundle: .app)
            return nil
        }
        return (year, km)
    }

    private func save() {
        errorMessage = nil
        guard let valid = validate() else { return }
        saving = true

        Task {
            defer { saving = false }
            do throws(APIError) {
                let saved: VehicleResponse
                if let vehicle = original {
                    // 바뀐 칸만
                    var request = VehicleUpdateRequest()
                    if plate.trimmed != vehicle.plateNumber { request.plateNumber = plate.trimmed }
                    if manufacturer.trimmed != vehicle.manufacturer { request.manufacturer = manufacturer.trimmed }
                    if modelName.trimmed != vehicle.modelName { request.modelName = modelName.trimmed }
                    if let year = valid.year, year != vehicle.modelYear { request.modelYear = year }
                    if color != vehicle.paint {
                        if color == nil {
                            request.clearColor = true
                        } else if CarPaint.isCustom(color) {
                            request.customColor = color
                        } else {
                            request.color = color
                        }
                    }
                    if powertrain != (vehicle.powertrain ?? "COMBUSTION") { request.powertrain = powertrain }
                    // 전기차에는 유종이 없음. 동력을 전기로 바꾸면 서버가 비움
                    if powertrain != "ELECTRIC", fuelType != vehicle.fuelType {
                        if let fuelType { request.fuelType = fuelType } else { request.clearFuelType = true }
                    }
                    if bodyType != BodyType.known(vehicle.bodyType) {
                        if let bodyType { request.bodyType = bodyType } else { request.clearBodyType = true }
                    }
                    saved = try await VehiclesAPI.update(vehicle.id, request)
                } else {
                    saved = try await VehiclesAPI.register(.init(
                        plateNumber: plate.trimmed,
                        manufacturer: manufacturer.trimmed,
                        modelName: modelName.trimmed,
                        modelYear: valid.year ?? 0,
                        odometer: valid.km,
                        color: CarPaint.isCustom(color) ? nil : color,
                        customColor: CarPaint.isCustom(color) ? color : nil,
                        powertrain: powertrain,
                        fuelType: powertrain == "ELECTRIC" ? nil : fuelType,
                        bodyType: bodyType
                    ))
                }
                dismiss()
                onSaved(saved)
            } catch {
                errorMessage = error.displayMessage
            }
        }
    }
}

/// 차 색 고르기. 선택 안 함 + 견본 원 열 개 + 색상판, 아래는 고른 색 이름
struct PaintPicker: View {
    @Binding var selection: String?
    /// 다른 색을 골라 봐도 직접 고른 색을 잃지 않게
    @State private var lastCustom: String?

    var body: some View {
        VStack(spacing: 18) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 6), spacing: 14) {
                swatch(nil)
                ForEach(CarPaint.all, id: \.self) { swatch($0) }
                // 다른 색으로 바꾼 동안은 직접 고른 색의 견본. 누르면 돌아오고, 그다음부터 색상판
                // 시스템 색상판은 누름을 알려 주지 않고, 같은 색을 다시 고르면 set 도 부르지 않음
                if !CarPaint.isCustom(selection), let lastCustom {
                    swatch(lastCustom)
                } else {
                    palette
                }
            }
            preview
        }
        .sensoryFeedback(.selection, trigger: selection)
    }

    private var preview: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(verbatim: CarPaint.isCustom(selection) ? "\(label(selection)) \(selection ?? "")" : label(selection))
                .type(.body)
                .foregroundStyle(Odo.strong)
            Text("차 그림과 차량 목록에\u{00A0}쓰입니다.")
                .type(.caption)
                .foregroundStyle(Odo.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func label(_ name: String?) -> String {
        name.map(CarPaint.label) ?? String(localized: "선택 안 함", bundle: .app)
    }

    /// 시스템 색상판. 직접 고른 색이 없으면 지금 색에서 시작
    private var palette: some View {
        let selected = CarPaint.isCustom(selection)
        return ColorPicker(selection: Binding(
            get: { CarPaint.swatch(CarPaint.known(selection) ?? "SILVER") },
            set: { picked in
                let hex = CarPaint.hex(picked)
                lastCustom = hex
                selection = hex
            }
        ), supportsOpacity: false) {
            Text("색상판에서 고르기")
        }
        .labelsHidden()
        .frame(width: 36, height: 36)
        .padding(4)
        .overlay {
            Circle().strokeBorder(Odo.strong, lineWidth: selected ? 2 : 0)
                .allowsHitTesting(false)
        }
        .accessibilityIdentifier("color-palette")
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func swatch(_ name: String?) -> some View {
        let selected = selection == name
        return Button {
            if CarPaint.isCustom(selection) { lastCustom = selection }
            withAnimation(Motion.spring) { selection = name }
        } label: {
            ZStack {
                if let name {
                    PaintChip(name: name)
                } else {
                    Circle().fill(Odo.sunken)
                    Image(systemName: "slash.circle")
                        .font(.title3)
                        .foregroundStyle(Odo.faint)
                    Circle().strokeBorder(Odo.borderStrong, lineWidth: 1)
                }
            }
            .frame(width: 36, height: 36)
            .padding(4)
            .overlay {
                // 고른 것은 바깥 고리. 색이 아니라 대비로(DESIGN 3)
                Circle().strokeBorder(Odo.strong, lineWidth: selected ? 2 : 0)
            }
            .scaleEffect(selected ? 1 : 0.92)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label(name))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// 주행거리 갱신. 줄이는 값은 확인 뒤 정정(force)
struct OdometerSheet: View {
    let vehicle: VehicleResponse
    let onSaved: (VehicleResponse) -> Void

    @Environment(\.formatter) private var f
    @Environment(\.dismiss) private var dismiss

    @State private var text = ""
    @State private var initialText = ""
    @State private var saving = false
    @State private var errorMessage: String?
    @State private var confirmDecrease = false
    @State private var pendingJump: OdometerJump?

    var body: some View {
        NavigationStack {
            OdoForm {
                Section {
                    NumberField(title: "계기판 주행거리", text: $text, unit: f.units.distanceUnit)
                } footer: {
                    VStack(alignment: .leading) {
                        Text("지금 값: \(f.distance(vehicle.odometer))")
                        FormError(message: errorMessage)
                    }
                }
            }
            .navigationTitle("주행거리 갱신")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("취소") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("저장") { save(force: false) }
                        .disabled(saving)
                }
            }
            .odometerJumpConfirm($pendingJump) { save(force: false, jumpConfirmed: true) }
            .alert("주행거리를 줄일까요?", isPresented: $confirmDecrease) {
                Button("줄여서 정정", role: .destructive) { save(force: true) }
                Button("취소", role: .cancel) {}
            } message: {
                Text("자릿수를 잘못 넣은 값을 고칠 때만\u{00A0}쓰세요.\n주행거리는 보통 줄어들지\u{00A0}않습니다.")
            }
            .onAppear {
                let initial = NumberInput.text(Units.fromKm(Double(vehicle.odometer), f.units), digits: 0)
                text = initial
                initialText = initial
            }
        }
        .presentationDetents([.medium])
    }

    private func save(force: Bool, jumpConfirmed: Bool = false) {
        errorMessage = nil
        // 손대지 않은 칸은 저장값 그대로(마일 왕복 오차 방지)
        let km: Int
        if text == initialText {
            km = vehicle.odometer
        } else {
            guard let value = NumberInput.parse(text), value >= 0 else {
                errorMessage = String(localized: "주행거리를 숫자로 적어\u{00A0}주세요.", bundle: .app)
                return
            }
            km = Units.toKm(value, f.units)
        }
        guard km <= Limits.maxOdometer else {
            errorMessage = String(localized: "주행거리가 너무 큽니다.", bundle: .app)
            return
        }
        // 줄이는 정정은 주인만(서버 403). 보내기 전에 알림
        if vehicle.isShared, km < vehicle.odometer {
            errorMessage = String(localized: "주행거리를 줄이는 정정은 차 주인만 할 수\u{00A0}있습니다.", bundle: .app)
            return
        }
        if !jumpConfirmed, OdometerCheck.looksBigJump(km, base: vehicle.odometer) {
            pendingJump = OdometerJump(from: vehicle.odometer, to: km)
            return
        }

        saving = true
        Task {
            defer { saving = false }
            do throws(APIError) {
                let saved = try await VehiclesAPI.updateOdometer(vehicle.id, .init(odometer: km, force: force ? true : nil))
                dismiss()
                onSaved(saved)
            } catch {
                if error.code == "ODOMETER_DECREASE" {
                    confirmDecrease = true
                } else {
                    errorMessage = error.displayMessage
                }
            }
        }
    }
}
