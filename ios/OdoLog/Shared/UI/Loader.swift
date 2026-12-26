import SwiftUI
import Observation

extension Error {
    /// 화면이 다룰 오류. 우리 요청이 아닌 실패는 서버 오류로
    var api: APIError {
        (self as? APIError) ?? .server(status: 500, body: nil)
    }
}

/// 한 화면의 조회 상태. 다시 읽는 동안 옛 값을 그대로 보여 줌(웹 카드와 같은 동작)
@Observable
final class Loader<T> {
    var value: T?
    var error: APIError?
    private(set) var isLoading = false

    func load(_ operation: () async throws -> T) async {
        isLoading = true
        defer { isLoading = false }
        do {
            value = try await operation()
            error = nil
        } catch {
            // 화면을 떠나 취소된 조회는 오류로 보이지 않게
            if case .cancelled = error.api { return }
            self.error = error.api
        }
    }
}

/// 처음 읽는 중·실패·내용 세 갈래. 값이 한 번 오면 이후 실패에도 내용 유지
struct LoadStateView<T, Content: View>: View {
    let loader: Loader<T>
    let retry: () async -> Void
    @ViewBuilder let content: (T) -> Content

    var body: some View {
        if let value = loader.value {
            content(value)
        } else if let error = loader.error {
            ScrollView {
                Card {
                    EmptyState(symbol: "exclamationmark.circle", title: String(localized: "불러오지 못했습니다", bundle: .app),
                               message: error.displayMessage) {
                        Button("다시 시도") { Task { await retry() } }
                            .buttonStyle(.glass(.small))
                    }
                }
                .padding(20)
            }
            .background(Odo.background)
        } else {
            LoadingPlaceholder()
        }
    }
}

/// 사용자 설정에 맞춘 표기. 로그인 뒤 RootView 가 넣음
extension EnvironmentValues {
    @Entry var formatter = Formatter.fallback
}

extension Formatter {
    static let fallback = Formatter(user: UserResponse(
        email: "", nickname: "", language: "KO", timeZone: "Asia/Seoul", currency: "KRW", unitSystem: "KM_PER_L"
    ))
}

/// 차량 상세로 가는 길. 홈·차량 탭이 같이 씀
struct VehicleRoute: Hashable {
    let id: String
}

/// 탭과 차량 탭의 쌓인 화면. 링크로 특정 차를 열 때 씀
@Observable
final class AppRouter {
    enum TabKey: Hashable { case home, vehicles, profile }

    /// 링크의 new= 값. 차량 상세가 열리자마자 띄울 새 기록 폼
    /// services 는 시작하기의 빠른 정비(기억나는 최근 정비 여러 개)
    enum NewRecord: String { case fuel, maintenance, services, expense }

    struct PendingForm: Equatable {
        let vehicleId: String
        let kind: NewRecord
        /// 고르고 온 정비 종류. 정비 폼에서만
        var service: ServicePreset?
    }

    /// 만든 종류는 이름으로. 있으면 type 은 OTHER
    struct ServicePreset: Equatable {
        let type: String
        let customTypeName: String?
    }

    var tab: TabKey = .home
    var vehiclePath = NavigationPath()
    /// 차량 상세가 읽기를 마치면 가져가 비움
    var pendingForm: PendingForm?
    /// 차량 목록이 등록 폼을 띄우고 비움
    var pendingRegister = false

    /// 차량 탭의 등록 폼까지. 탭만 옮기면 이미 그 탭일 때 눌러도 아무 일이 없음
    func registerVehicle() {
        tab = .vehicles
        vehiclePath = NavigationPath()
        pendingRegister = true
    }

    func openVehicle(_ id: String, newRecord: NewRecord? = nil) {
        tab = .vehicles
        vehiclePath = NavigationPath([VehicleRoute(id: id)])
        pendingForm = newRecord.map { PendingForm(vehicleId: id, kind: $0) }
    }
}
