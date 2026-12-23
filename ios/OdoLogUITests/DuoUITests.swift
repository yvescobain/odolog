import XCTest

/// iPhone Duo 를 접고 펴는 시험. 경첩이 없는 시뮬레이터에서는 건너뜀
/// 돌리는 법: ODOLOG_SIMULATOR="iPhone Duo" ./scripts/ios-test.sh -only-testing:OdoLogUITests/DuoUITests
@MainActor
final class DuoUITests: XCTestCase {
    private var app: XCUIApplication!
    private let env = ProcessInfo.processInfo.environment

    override func setUp() async throws {
        continueAfterFailure = false
        try XCTSkipIf(XCUIDevice.shared.hinge == nil, "경첩이 있는 기기에서만")
        try XCTSkipIf((env["ODOLOG_TEST_EMAIL"] ?? "").isEmpty, "scripts/ios-test.sh 로 돌려야 함")
        app = XCUIApplication()
        app.launchEnvironment["ODOLOG_API_BASE_URL"] = env["ODOLOG_TEST_SERVER"]
        app.launchEnvironment["ODOLOG_DEBUG_EMAIL"] = env["ODOLOG_TEST_EMAIL"]
        app.launchEnvironment["ODOLOG_DEBUG_PASSWORD"] = env["ODOLOG_TEST_PASSWORD"]
        app.launchArguments += ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
    }

    override func tearDown() async throws {
        XCUIDevice.shared.orientation = .portrait
        XCUIDevice.shared.hinge?.angle = 0
    }

    /// 세로 탭 바는 시험 도구에 tabBar 가 아니라 toolbar 로 보임
    private func tabButton(_ name: String) -> XCUIElement { app.buttons[name].firstMatch }

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func pose(open: Bool, _ orientation: UIDeviceOrientation = .portrait) {
        XCUIDevice.shared.hinge?.angle = open ? .pi : 0
        XCUIDevice.shared.orientation = orientation
        // 화면이 바뀌는 연출이 끝난 뒤
        sleep(2)
    }

    /// 접고 펴면 화면 크기가 도중에 바뀜. 다시 만들어지면 적던 것이 사라짐
    func test_폼을_적다가_펴고_접어도_적은_것이_남는다() {
        pose(open: false)
        app.launch()
        let tab = tabButton("차량")
        XCTAssertTrue(tab.waitForExistence(timeout: 20), "로그인 뒤 탭이 보여야 함")
        shot("closed-home")
        tab.tap()
        let add = app.buttons["차량 등록"].firstMatch
        XCTAssertTrue(add.waitForExistence(timeout: 10), "등록 버튼")
        add.tap()
        let maker = app.textFields.matching(NSPredicate(format: "label BEGINSWITH '제조사'")).firstMatch
        XCTAssertTrue(maker.waitForExistence(timeout: 10), "등록 폼")
        maker.tap()
        maker.typeText("기아")

        pose(open: true)
        shot("open-form")
        XCTAssertEqual(maker.value as? String, "기아", "펴도 남아야 함")
        pose(open: true, .landscapeLeft)
        shot("open-form-tall")
        XCTAssertEqual(maker.value as? String, "기아", "돌려도 남아야 함")
        pose(open: false)
        XCTAssertEqual(maker.value as? String, "기아", "접어도 남아야 함")

        app.buttons["취소"].firstMatch.tap()
        pose(open: true)
        tabButton("내 정보").tap()
        sleep(1)
        shot("open-profile")
    }
}
