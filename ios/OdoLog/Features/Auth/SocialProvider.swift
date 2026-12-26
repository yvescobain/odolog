import SwiftUI

/// 외부 로그인(서버 SocialProvider 의 path). 두 곳이 같은 화면을 쓰고 문구만 다름
enum SocialProvider: String, Identifiable, CaseIterable {
    case kakao
    case google

    var id: Self { self }
    var path: String { "/api/auth/\(rawValue)" }

    /// 한국어는 카카오, 카카오를 안 쓰는 나머지는 구글이 위(웹 socialOrder)
    static var ordered: [SocialProvider] {
        AppLanguage.chosen == .ko ? [.kakao, .google] : [.google, .kakao]
    }

    var name: String {
        switch self {
        case .kakao: String(localized: "카카오", bundle: .app)
        case .google: String(localized: "구글", bundle: .app)
        }
    }

    /// 로그인 화면의 버튼
    var loginTitle: String {
        switch self {
        case .kakao: String(localized: "카카오 로그인", bundle: .app)
        case .google: String(localized: "Google 계정으로 로그인", bundle: .app)
        }
    }

    /// 가입 화면의 버튼
    var startTitle: String {
        switch self {
        case .kakao: String(localized: "카카오로 시작하기", bundle: .app)
        case .google: String(localized: "Google 계정으로 계속하기", bundle: .app)
        }
    }

    /// 내 정보의 줄과 제목
    var linkTitle: String {
        switch self {
        case .kakao: String(localized: "카카오 로그인", bundle: .app)
        case .google: String(localized: "구글 로그인", bundle: .app)
        }
    }

    var failed: String {
        switch self {
        case .kakao: String(localized: "카카오로 로그인하지\u{00A0}못했습니다.\n잠시 뒤 다시 시도해\u{00A0}주세요.", bundle: .app)
        case .google: String(localized: "구글로 로그인하지\u{00A0}못했습니다.\n잠시 뒤 다시 시도해\u{00A0}주세요.", bundle: .app)
        }
    }

    var emailRequired: String {
        switch self {
        case .kakao: String(localized: "카카오계정에 인증된 이메일이 없어 로그인할 수\u{00A0}없습니다.\n카카오에서 이메일을 인증하거나 이메일로 가입해\u{00A0}주세요.", bundle: .app)
        case .google: String(localized: "이 구글 계정의 이메일은 Gmail 주소가 아니어서 바로 로그인할 수\u{00A0}없습니다.\n이메일로 가입하거나 로그인한 뒤 내 정보에서 구글을 연결해\u{00A0}주세요.", bundle: .app)
        }
    }

    var linkedToAnother: String {
        switch self {
        case .kakao: String(localized: "같은 이메일의 계정이 이미 다른 카카오계정과 연결되어\u{00A0}있습니다.\n이메일과 비밀번호로 로그인해\u{00A0}주세요.", bundle: .app)
        case .google: String(localized: "같은 이메일의 계정이 이미 다른 구글 계정과 연결되어\u{00A0}있습니다.\n이메일과 비밀번호로 로그인해\u{00A0}주세요.", bundle: .app)
        }
    }

    var expired: String {
        switch self {
        case .kakao: String(localized: "카카오 확인이\u{00A0}만료되었습니다.\n이 창을 닫고 카카오 버튼을 다시 눌러\u{00A0}주세요.", bundle: .app)
        case .google: String(localized: "구글 확인이\u{00A0}만료되었습니다.\n이 창을 닫고 구글 버튼을 다시 눌러\u{00A0}주세요.", bundle: .app)
        }
    }

    var linked: String {
        switch self {
        case .kakao: String(localized: "카카오계정과 연결되어\u{00A0}있습니다.", bundle: .app)
        case .google: String(localized: "구글 계정과 연결되어\u{00A0}있습니다.", bundle: .app)
        }
    }

    /// 연결하지 않았을 때의 설명
    var unlinkedNow: String {
        switch self {
        case .kakao: String(localized: "연결하면 카카오 버튼으로도 이 계정에 로그인할 수\u{00A0}있습니다.\n카카오계정의 이메일이 달라도\u{00A0}됩니다.", bundle: .app)
        case .google: String(localized: "연결하면 구글 버튼으로도 이 계정에 로그인할 수\u{00A0}있습니다.\n구글 계정의 이메일이 달라도\u{00A0}됩니다.", bundle: .app)
        }
    }

    var linkAction: String {
        switch self {
        case .kakao: String(localized: "카카오 연결하기", bundle: .app)
        case .google: String(localized: "구글 연결하기", bundle: .app)
        }
    }

    var justLinked: String {
        switch self {
        case .kakao: String(localized: "카카오를\u{00A0}연결했습니다.\n다음부터 카카오 버튼으로 로그인할 수\u{00A0}있습니다.", bundle: .app)
        case .google: String(localized: "구글을\u{00A0}연결했습니다.\n다음부터 구글 버튼으로 로그인할 수\u{00A0}있습니다.", bundle: .app)
        }
    }

    var taken: String {
        switch self {
        case .kakao: String(localized: "이 카카오계정은 이미 다른 오도로그 계정과 연결되어\u{00A0}있습니다.", bundle: .app)
        case .google: String(localized: "이 구글 계정은 이미 다른 오도로그 계정과 연결되어\u{00A0}있습니다.", bundle: .app)
        }
    }

    var another: String {
        switch self {
        case .kakao: String(localized: "이 계정은 이미 다른 카카오계정과 연결되어\u{00A0}있습니다.", bundle: .app)
        case .google: String(localized: "이 계정은 이미 다른 구글 계정과 연결되어\u{00A0}있습니다.", bundle: .app)
        }
    }

    var linkFailed: String {
        switch self {
        case .kakao: String(localized: "카카오를 연결하지\u{00A0}못했습니다.\n다시 시도해\u{00A0}주세요.", bundle: .app)
        case .google: String(localized: "구글을 연결하지\u{00A0}못했습니다.\n다시 시도해\u{00A0}주세요.", bundle: .app)
        }
    }

    var justUnlinked: String {
        switch self {
        case .kakao: String(localized: "카카오 연결을\u{00A0}끊었습니다.\n이메일이 같은 카카오계정으로 로그인하면 다시\u{00A0}연결됩니다.", bundle: .app)
        case .google: String(localized: "구글 연결을\u{00A0}끊었습니다.\n이메일이 같은 구글 계정으로 로그인하면 다시\u{00A0}연결됩니다.", bundle: .app)
        }
    }
}
