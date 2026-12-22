import SwiftUI

/// 약관·개인정보처리방침. 본문은 웹 한 곳(네 언어 사전)이라 앱은 그 화면을 엶
enum LegalPage {
    case terms
    case privacy

    var url: URL {
        switch self {
        case .terms: APIConfig.webURL.appending(path: "terms")
        case .privacy: APIConfig.webURL.appending(path: "privacy")
        }
    }
}

/// 내 정보의 약관 두 줄. 앱 밖(사파리)으로 나간다는 화살표
struct LegalLinksSection: View {
    var body: some View {
        Section {
            row("이용약관", page: .terms)
            row("개인정보처리방침", page: .privacy)
            NavigationLink("오픈소스 라이선스") { LicensesView() }
        }
    }

    private func row(_ title: LocalizedStringKey, page: LegalPage) -> some View {
        Link(destination: page.url) {
            HStack {
                Text(title)
                    .foregroundStyle(Odo.foreground)
                Spacer()
                Image(systemName: "arrow.up.right")
                    .font(.footnote)
                    .foregroundStyle(Odo.faint)
                    .accessibilityHidden(true)
            }
        }
    }
}

/// 가입 안내 한 줄과 두 링크(웹 AgreementLine)
struct SignUpAgreement: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("가입하면 이용약관과 개인정보처리방침에 동의하게\u{00A0}됩니다.")
            HStack(spacing: 16) {
                Link("이용약관", destination: LegalPage.terms.url)
                Link("개인정보처리방침", destination: LegalPage.privacy.url)
            }
            .foregroundStyle(Odo.strong)
            .underline()
        }
    }
}
