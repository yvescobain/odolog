import AuthenticationServices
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

    func open(_ url: URL, callbackScheme: String) async -> Result<URL, Failure> {
        let old = session
        finish(current, .failure(.cancelled))
        old?.cancel()

        current += 1
        let number = current
        return await withCheckedContinuation { continuation in
            waiting = continuation
            // 시스템이 다른 스레드에서 부를 수 있음. 기본 격리를 물려받으면 그 자리에서 앱이 멈춤
            let session = ASWebAuthenticationSession(url: url, callback: .customScheme(callbackScheme)) { @Sendable back, error in
                let cancelled = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                Task { @MainActor in
                    WebLoginWindow.shared.finish(number, back.map { .success($0) } ?? .failure(cancelled ? .cancelled : .failed))
                }
            }
            session.presentationContextProvider = self
            self.session = session
            if !session.start() { finish(number, .failure(.failed)) }
        }
    }

    private func finish(_ number: Int, _ result: Result<URL, Failure>) {
        guard number == current, let waiting else { return }
        self.waiting = nil
        session = nil
        waiting.resume(returning: result)
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
        return scene?.keyWindow ?? scene.map(ASPresentationAnchor.init(windowScene:)) ?? ASPresentationAnchor()
    }
}
