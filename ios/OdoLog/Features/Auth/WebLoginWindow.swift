import AuthenticationServices
import OSLog
import UIKit

/// 시스템 로그인 창 하나. SwiftUI 의 webAuthenticationSession 대신 직접 관리
/// 취소한 뒤 시스템이 끝났다고 알려 주지 않는 일이 있어, 다시 누르면 앞의 창을 정리하고 새로 엶
final class WebLoginWindow: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let shared = WebLoginWindow()

    enum Failure: Error {
        case cancelled
        case failed
    }

    private var session: ASWebAuthenticationSession?
    private var waiting: CheckedContinuation<Result<URL, Failure>, Never>?
    /// 지금 창의 번호. 정리한 창의 늦은 답을 거르려고
    private var current = 0
    private var openedAt = ContinuousClock.now
    private let log = Logger(subsystem: "app.odolog.ios", category: "WebLogin")

    /// 확인 창이 뜨기까지 걸리는 시간. 그 사이 또 누른 것은 같은 누름으로 봄
    private static let opening = Duration.seconds(2)
    /// 앞의 창이 다 닫히기를 기다리는 시간. 닫히는 중에 새로 열면 새 창까지 함께 닫힘
    private static let closing = Duration.milliseconds(800)

    func open(_ url: URL, callbackScheme: String) async -> Result<URL, Failure> {
        if waiting != nil, ContinuousClock.now - openedAt < Self.opening { return .failure(.cancelled) }

        let old = session
        finish(current, .failure(.cancelled))
        current += 1
        let number = current
        openedAt = .now
        if let old {
            log.notice("끝나지 않은 앞의 창을 닫고 새로 엶")
            old.cancel()
            try? await Task.sleep(for: Self.closing)
            // 기다리는 사이 또 눌렀으면 그쪽이 엶
            guard number == current else { return .failure(.cancelled) }
        }

        let shownBefore = presentedCount
        let result = await withCheckedContinuation { continuation in
            waiting = continuation
            // 시스템이 다른 스레드에서 부를 수 있음. 기본 격리를 물려받으면 그 자리에서 앱이 멈춤
            let session = ASWebAuthenticationSession(url: url, callback: .customScheme(callbackScheme)) { @Sendable back, error in
                let code = (error as? NSError)?.code
                let cancelled = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                Task { @MainActor in
                    WebLoginWindow.shared.log.notice("창 \(number) 끝남. 돌아옴 \(back != nil), 오류 \(code ?? 0)")
                    WebLoginWindow.shared.finish(number, back.map { .success($0) } ?? .failure(cancelled ? .cancelled : .failed))
                }
            }
            session.presentationContextProvider = self
            self.session = session
            if !session.start() { finish(number, .failure(.failed)) }
        }
        await waitUntilClosed(shownBefore)
        return result
    }

    /// 답은 창이 닫히는 중에 먼저 옴. 그때 닉네임 시트를 띄우면 iOS 가 거절하고 다시 띄우지 않음
    private func waitUntilClosed(_ shownBefore: Int) async {
        let started = ContinuousClock.now
        while presentedCount > shownBefore, ContinuousClock.now - started < .seconds(3) {
            try? await Task.sleep(for: .milliseconds(50))
        }
        log.notice("창이 닫히기까지 \((ContinuousClock.now - started).formatted(.units(allowed: [.milliseconds]))), 남은 화면 \(self.presentedCount - shownBefore)")
    }

    /// 앱 화면 위에 떠 있는 시트·창의 수
    private var presentedCount: Int {
        var top = anchorWindow?.rootViewController
        var count = 0
        while let next = top?.presentedViewController {
            top = next
            count += 1
        }
        return count
    }

    private func finish(_ number: Int, _ result: Result<URL, Failure>) {
        guard number == current, let waiting else { return }
        self.waiting = nil
        session = nil
        waiting.resume(returning: result)
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        // 새로 만든 창을 주면 붙잡는 곳이 없어 곧 사라지고 로그인 창도 함께 닫힘. 화면에 있는 것부터
        anchorWindow ?? ASPresentationAnchor()
    }

    private var anchorWindow: UIWindow? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
        return scene?.keyWindow ?? scene?.windows.first
    }
}
