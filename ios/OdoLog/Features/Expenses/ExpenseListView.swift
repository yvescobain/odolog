import SwiftUI

/// 지출 전체. 날짜 내림차순(서버 기본값)
struct ExpenseListView: View {
    let vehicle: VehicleResponse

    @State private var records: [ExpenseResponse] = []
    /// 기록 id → 사진 수. 행의 카메라 표시
    @State private var photoCounts: [String: Int] = [:]
    @State private var page = 0
    @State private var hasNext = false
    @State private var loaded = false
    @State private var error: APIError?
    @State private var editing: ExpenseResponse?
    @State private var creating = false
    @State private var deleting: ExpenseResponse?
    @State private var actionError: String?

    var body: some View {
        Group {
            if !loaded, let error {
                EmptyState(symbol: "exclamationmark.circle", title: String(localized: "지출 기록을 불러오지\u{00A0}못했습니다.", bundle: .app), message: error.displayMessage) {
                    Button("다시 시도") { Task { await reload() } }
                        .buttonStyle(.glass(.small))
                }
            } else if !loaded {
                ProgressView()
            } else if records.isEmpty {
                EmptyState(symbol: "receipt", title: String(localized: "아직 적은 지출이 없습니다", bundle: .app), message: String(localized: "보험료나 자동차세를 적으면 홈의 유지비에 함께\u{00A0}더해집니다.", bundle: .app))
            } else {
                OdoList {
                    ForEach(records) { record in
                        Button { editing = record } label: { ExpenseRow(record: record, photoCount: photoCounts[record.id] ?? 0) }
                            .buttonStyle(.row)
                            .swipeActions {
                                Button("삭제", role: .destructive) { deleting = record }
                                    .tint(Odo.destructiveFill)
                            }
                    }
                    if hasNext {
                        Button("더 보기") { Task { await loadMore() } }
                            .foregroundStyle(Odo.foreground)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Odo.background)
        .navigationTitle("기타 지출")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button("지출 기록", systemImage: "plus") { creating = true }
            }
        }
        .task { await reload() }
        .refreshable { await reload() }
        // 사진은 저장과 따로 올라가므로 취소로 닫아도 수를 다시 셈
        .sheet(item: $editing, onDismiss: { Task { photoCounts = await PhotosAPI.counts(vehicle.id) } }) { record in
            ExpenseFormView(vehicle: vehicle, record: record) { Task { await reload() } }
        }
        .sheet(isPresented: $creating) {
            ExpenseFormView(vehicle: vehicle, record: nil) { Task { await reload() } }
        }
        .confirmationDialog("이 지출 기록을\u{00A0}삭제할까요?", isPresented: Binding(presenting: $deleting), titleVisibility: .visible, presenting: deleting) { record in
            Button("삭제", role: .destructive) { delete(record) }
            Button("취소", role: .cancel) { deleting = nil }
        }
        .alert("삭제하지 못했습니다", isPresented: Binding(presenting: $actionError)) {
            Button("확인") { actionError = nil }
        } message: {
            Text(actionError ?? "")
        }
    }

    private func reload() async {
        do throws(APIError) {
            let first = try await ExpensesAPI.list(vehicle.id, page: 0)
            records = first.items
            photoCounts = await PhotosAPI.counts(vehicle.id)
            page = 0
            hasNext = first.hasNext
            loaded = true
            error = nil
        } catch {
            // 화면을 떠나 취소된 조회는 오류로 보이지 않게
            if case .cancelled = error { return }
            self.error = error
        }
    }

    private func loadMore() async {
        guard let next = try? await ExpensesAPI.list(vehicle.id, page: page + 1) else { return }
        let known = Set(records.map(\.id))
        records += next.items.filter { !known.contains($0.id) }
        page += 1
        hasNext = next.hasNext
    }

    private func delete(_ record: ExpenseResponse) {
        deleting = nil
        Task {
            do throws(APIError) {
                try await ExpensesAPI.delete(vehicle.id, record.id)
                await reload()
            } catch {
                actionError = error.displayMessage
            }
        }
    }
}
