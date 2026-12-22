import SwiftUI

/// 단위가 붙는 숫자 입력칸. 오른쪽 정렬, 단위는 흐리게
/// 누르면 적힌 값을 통째로 고름. 커서만 놓이면 새로 친 숫자가 옛 값에 붙음(30500 + 30000)
struct NumberField: View {
    let title: LocalizedStringKey
    @Binding var text: String
    var unit: String = ""
    var decimal = false
    var prompt: String = ""

    @FocusState private var focused: Bool
    @State private var selection: TextSelection?

    var body: some View {
        LabeledContent(title) {
            HStack(spacing: 6) {
                TextField(title, text: $text, selection: $selection, prompt: Text(prompt))
                    .multilineTextAlignment(.trailing)
                    .keyboardType(decimal ? .decimalPad : .numberPad)
                    .labelsHidden()
                    .focused($focused)
                    .onChange(of: focused) { _, now in
                        guard now, !text.isEmpty else { return }
                        // 누른 자리에 커서를 놓는 시스템 동작이 끝난 뒤에
                        Task { selection = TextSelection(range: text.startIndex..<text.endIndex) }
                    }
                if !unit.isEmpty {
                    Text(unit)
                        .foregroundStyle(Odo.muted)
                }
            }
        }
    }
}

/// 이름표가 늘 보이는 글자 입력칸. 안내 글자만 두면 채운 뒤 무슨 칸인지 알 수 없음
struct NamedTextField: View {
    let title: LocalizedStringKey
    @Binding var text: String
    let prompt: LocalizedStringKey

    var body: some View {
        LabeledContent(title) {
            TextField(title, text: $text, prompt: Text(prompt))
                .multilineTextAlignment(.trailing)
                .labelsHidden()
        }
    }
}

/// 기록 날짜. 1900-01-01 ~ 사용자의 오늘. 처음 받은 날짜가 더 늦으면 그날까지
struct RecordDateField: View {
    let title: LocalizedStringKey
    @Binding var date: Date
    let initial: Date?
    /// 앞날을 받는 칸(마감일). 없으면 오늘까지
    var yearsAhead: Int? = nil

    @Environment(\.formatter) private var f

    var body: some View {
        DatePicker(title, selection: $date, in: range, displayedComponents: .date)
            .environment(\.timeZone, f.timeZone)
            .environment(\.locale, f.locale)
    }

    private var range: ClosedRange<Date> {
        let lower = DateOnly.date(from: Limits.minRecordDate, timeZone: f.timeZone) ?? .distantPast
        let today = DateOnly.date(from: f.todayString, timeZone: f.timeZone) ?? Date()
        var upper = max(today, initial ?? today)
        if let yearsAhead, let year = Int(f.todayString.prefix(4)),
           let last = DateOnly.date(from: "\(year + yearsAhead - 1)-12-31", timeZone: f.timeZone) {
            upper = last
        }
        // 그날 끝까지 고를 수 있게
        return lower...upper.addingTimeInterval(86_399)
    }
}

/// 입력칸 아래의 오류 한 줄
struct FormError: View {
    let message: String?

    var body: some View {
        if let message {
            Text(message)
                .font(.footnote)
                .foregroundStyle(Odo.destructive)
        }
    }
}

/// 입력칸 검사 실패. 화면에 그대로 보일 문구
struct InputProblem: Error {
    let message: String
    init(_ message: String) { self.message = message }
}

extension String {
    /// 앞뒤 공백 제거. 서버 InputText 가 한 번 더 정리
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }

    /// 비었으면 nil. 선택 입력의 "없음"
    var nilIfBlank: String? { trimmed.isEmpty ? nil : trimmed }

    /// 한 덩어리로 묶음(줄바꿈 금지 공백). "2026. 11. 1." 이 날짜 중간에서 갈리지 않게. 웹 whitespace-nowrap
    var unbroken: String { replacingOccurrences(of: " ", with: "\u{00A0}") }
}

extension [String] {
    /// 덩어리마다 묶고 " · " 로 이음. 좁으면 덩어리째 다음 줄로
    func joinedUnbroken(separator: String = " · ") -> String {
        map(\.unbroken).joined(separator: separator)
    }
}

/// 급증 확인을 기다리는 값. 올라간 주행거리는 정정으로만 되돌아가서 저장 전에 한 번 묻는다
struct OdometerJump: Identifiable {
    let from: Int
    let to: Int
    var id: String { "\(from)-\(to)" }
}

extension View {
    /// 급증 확인 창. 저장을 누르면 onConfirm
    func odometerJumpConfirm(_ jump: Binding<OdometerJump?>, onConfirm: @escaping () -> Void) -> some View {
        modifier(OdometerJumpConfirm(jump: jump, onConfirm: onConfirm))
    }
}

private struct OdometerJumpConfirm: ViewModifier {
    @Binding var jump: OdometerJump?
    let onConfirm: () -> Void
    @Environment(\.formatter) private var f

    func body(content: Content) -> some View {
        content.alert(
            "이대로 저장할까요?",
            isPresented: Binding(get: { jump != nil }, set: { if !$0 { jump = nil } }),
            presenting: jump
        ) { _ in
            Button("저장") {
                jump = nil
                onConfirm()
            }
            Button("취소", role: .cancel) { jump = nil }
        } message: { jump in
            Text("주행거리가 \(f.distance(jump.from)) 에서 \(f.distance(jump.to)) 로 크게\u{00A0}뜁니다.\n자릿수가 틀리면 차량 주행거리가 그 값에\u{00A0}묶입니다.")
        }
    }
}
