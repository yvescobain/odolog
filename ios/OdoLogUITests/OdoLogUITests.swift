import XCTest

/// 진짜 화면을 눌러 보는 시험. 서버·계정은 scripts/ios-test.sh 가 준비해 환경변수로 넘김
@MainActor
final class OdoLogUITests: XCTestCase {
    private var app: XCUIApplication!
    private let env = ProcessInfo.processInfo.environment

    private var email: String { env["ODOLOG_TEST_EMAIL"] ?? "" }
    private var password: String { env["ODOLOG_TEST_PASSWORD"] ?? "" }

    override func setUp() async throws {
        continueAfterFailure = false
        try XCTSkipIf(email.isEmpty, "scripts/ios-test.sh 로 돌려야 함")
        app = XCUIApplication()
        app.launchEnvironment["ODOLOG_API_BASE_URL"] = env["ODOLOG_TEST_SERVER"]
        app.launchArguments += ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
    }

    /// 끝난 자리의 화면. 실패했을 때 무엇이 떠 있었는지 보려고
    override func tearDown() async throws {
        if app != nil { shot("end-\(name.contains("test1") ? 1 : name.contains("test2") ? 2 : name.contains("test3") ? 3 : name.contains("test4") ? 4 : name.contains("test5") ? 5 : name.contains("test6") ? 6 : name.contains("test7") ? 7 : 8)") }
    }

    // MARK: 도우미

    /// 문구의 줄바꿈 금지 공백까지 적지 않으려고 일부로 찾음
    private func text(_ part: String, in root: XCUIElement? = nil) -> XCUIElement {
        (root ?? app).descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch
    }

    private func wait(_ element: XCUIElement, _ message: String, timeout: TimeInterval = 10, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.waitForExistence(timeout: timeout), message, file: file, line: line)
    }

    /// 누를 수 있는 자리까지 내려가서 누름
    private func tap(_ element: XCUIElement, _ message: String, file: StaticString = #filePath, line: UInt = #line) {
        for _ in 0..<14 where !(element.exists && element.isHittable) {
            if !element.waitForExistence(timeout: 1) || !element.isHittable { app.swipeUp(velocity: .slow) }
        }
        XCTAssertTrue(element.exists && element.isHittable, message, file: file, line: line)
        element.tap()
    }

    /// 탭 바 밑에 깔린 것도 누를 수 있다고 나와 탭 바가 눌림. 그 위로 올라올 때까지 내림
    private func raise(_ element: XCUIElement) {
        for _ in 0..<14 where !element.exists || element.frame.maxY > app.frame.maxY - 180 { app.swipeUp(velocity: .slow) }
    }

    /// 이름(이름표나 안내 글자)이 이 말로 시작하는 입력칸
    private func field(_ name: String) -> XCUIElement {
        app.textFields.matching(NSPredicate(format: "label BEGINSWITH %@ OR placeholderValue BEGINSWITH %@", name, name)).firstMatch
    }

    /// 칸을 비우고 새로 적음
    private func fill(_ field: XCUIElement, _ value: String) {
        field.tap()
        if let old = field.value as? String, !old.isEmpty, old != field.placeholderValue {
            field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: old.count + 2))
        }
        field.typeText(value)
    }

    private func launchLoggedIn() {
        app.launchEnvironment["ODOLOG_DEBUG_EMAIL"] = email
        app.launchEnvironment["ODOLOG_DEBUG_PASSWORD"] = password
        app.launch()
        wait(app.tabBars.buttons["홈"], "로그인 뒤 탭이 보여야 함", timeout: 20)
    }

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    // MARK: 시험

    func test1_로그인은_틀리면_알리고_맞으면_들어간다() {
        app.launch()
        if app.tabBars.buttons["내 정보"].waitForExistence(timeout: 5) { logOut() }
        let mail = app.textFields.firstMatch
        wait(mail, "로그인 화면이 보여야 함")
        mail.tap()
        mail.typeText(email)
        let secret = app.secureTextFields.firstMatch
        secret.tap()
        secret.typeText("wrong-password")
        app.buttons["로그인"].firstMatch.tap()
        wait(text("이메일 또는 비밀번호가"), "틀린 비밀번호를 알려야 함")
        shot("login-error")

        fill(secret, password)
        app.buttons["로그인"].firstMatch.tap()
        // 키체인 저장을 묻는 시스템 창
        let later = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["나중에"]
        if later.waitForExistence(timeout: 3) { later.tap() }
        wait(app.tabBars.buttons["홈"], "맞으면 홈으로", timeout: 15)
    }

    func test2_차를_등록하고_주유와_정비를_적으면_계산이_나온다() {
        launchLoggedIn()
        app.tabBars.buttons["차량"].tap()
        tap(app.buttons["첫 차량 등록하기"].firstMatch, "빈 목록의 등록 버튼")
        wait(app.navigationBars["차량 등록"], "등록 폼이 열려야 함")
        shot("vehicle-form")
        fill(field("차량 번호"), "12가3456")
        fill(field("제조사"), "기아")
        fill(field("모델명"), "카니발")
        wait(app.images["car-stage"], "모델명을 적으면 차가 나타나야 함")
        XCTAssertEqual(app.images["car-stage"].label, "승합차", "카니발은 승합차")
        shot("vehicle-form-car")
        // 시스템 색상판에서 고른 색도 그림에. 다른 색을 골라 봤다가 다시 누르면 돌아옴
        let palette = app.descendants(matching: .any)["color-palette"].firstMatch
        for _ in 0..<4 where !palette.isHittable { app.swipeUp(velocity: .slow) }
        tap(palette, "색상판")
        tap(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH '빨간색 5'")).firstMatch, "격자의 빨강")
        shot("color-palette")
        app.buttons["닫기"].firstMatch.tap()
        wait(text("직접 고른 색 #"), "고른 색의 값이 보여야 함")
        tap(app.buttons["파랑"].firstMatch, "이름 색으로")
        XCTAssertTrue(text("직접 고른 색 #").waitForNonExistence(timeout: 5), "이름 색으로 바뀌어야 함")
        tap(app.buttons["직접 고른 색"].firstMatch, "직접 고른 색의 견본")
        wait(text("직접 고른 색 #"), "다시 누르면 고른 색으로 돌아와야 함")
        // 그림은 폼 위쪽. 화면 밖이면 목록이 치워 둠
        for _ in 0..<4 where !app.images["car-stage"].exists || !app.images["car-stage"].isHittable { app.swipeDown(velocity: .slow) }
        XCTAssertEqual(app.images["car-stage"].label, "승합차, 직접 고른 색")
        shot("vehicle-form-custom")
        fill(field("연식"), "2020")
        tap(app.buttons.matching(NSPredicate(format: "label CONTAINS '유종'")).firstMatch, "유종 고르기")
        tap(app.buttons["경유"].firstMatch, "경유")
        let distance = field("지금 주행거리")
        for _ in 0..<5 where !distance.isHittable { app.swipeUp(velocity: .slow) }
        fill(distance, "30000")
        app.navigationBars.buttons["저장"].tap()
        wait(text("12가3456"), "등록한 차가 보여야 함")
        if !app.buttons["주유 기록하기"].waitForExistence(timeout: 3) { text("12가3456").tap() }
        // 첫 차를 등록하면 탭 바 위 버튼이 바로 기록하기로
        wait(text("새 기록 적기, 카니발"), "등록한 차로 바뀌어야 함")

        // 가득 두 번 → 첫 연비
        for (odometer, liters) in [("30500", "40"), ("31000", "40")] {
            tap(app.buttons["주유 기록하기"].firstMatch, "주유 기록하기")
            wait(app.buttons.matching(NSPredicate(format: "label CONTAINS '유종' AND label CONTAINS '경유'")).firstMatch, "차량의 유종에서 시작해야 함")
            // 지우지 않고 그대로 침. 적힌 값이 통째로 골라져 있어야 함
            field("주행거리").tap()
            app.typeText(odometer)
            fill(field("결제 금액"), "60000")
            if odometer == "31000" {
                // 단가만 알아도 됨. 60,000 ÷ 1,500
                fill(field("L당 단가"), "1500")
                XCTAssertEqual(field("주유량").value as? String, liters, "주유량을 계산해야 함")
                shot("fuel-price")
            } else {
                fill(field("주유량"), liters)
                XCTAssertEqual(field("L당 단가").value as? String, "1500", "단가를 계산해야 함")
            }
            app.navigationBars.buttons["저장"].tap()
            XCTAssertTrue(app.navigationBars["주유 기록"].waitForNonExistence(timeout: 10), "저장하면 폼이 닫혀야 함")
        }
        wait(text("31,000"), "주행거리가 따라 올라야 함")
        for _ in 0..<2 { app.swipeDown() }
        shot("vehicle-top")
        // 옆으로 끌면 돌고, 위아래로 밀면 화면이 스크롤됨
        let car = app.images["car-stage"]
        wait(car, "상세 맨 위의 차 그림")
        XCTAssertEqual(car.label, "승합차, 직접 고른 색", "저장한 색으로 그려야 함")
        let before = car.screenshot().pngRepresentation
        car.swipeLeft()
        XCTAssertNotEqual(car.screenshot().pngRepresentation, before, "옆으로 끌면 돌아야 함")
        shot("vehicle-turned")

        tap(app.buttons["정비 기록하기"].firstMatch, "정비 기록하기")
        wait(app.navigationBars.buttons["저장"], "정비 폼")
        shot("maintenance-form")
        text("고르세요").tap()
        tap(app.buttons["엔진오일"].firstMatch, "엔진오일")
        app.navigationBars.buttons["저장"].tap()
        let next = app.buttons.matching(NSPredicate(format: "label CONTAINS '엔진오일' AND label CONTAINS '남음'")).firstMatch
        tap(next, "다음 정비 줄(남은 양)")
        shot("interval")

        // 주기를 바꾸면 다음 시점이 바뀜
        fill(field("거리"), "8000")
        app.navigationBars.buttons["저장"].tap()
        wait(text("39,000"), "31,000 + 8,000")
        shot("next-service")
        app.swipeUp()
        wait(text("12.5"), "500km ÷ 40L")
        shot("fuel-summary")
    }

    func test3_주유를_눌러_수정_화면에서_지운다() {
        app.launchArguments += ["-odolog-theme", "dark"]
        launchLoggedIn()
        openVehicle()
        wait(app.images["car-stage"], "차 그림")
        sleep(1)
        shot("vehicle-dark")
        // 사진 앱에서 고르면 그림 대신 사진, 다시 열어도 사진, 지우면 그림으로
        tap(app.buttons["내 차 사진 넣기"].firstMatch, "사진 넣기")
        // 사진 앱은 다른 프로세스라 떠오르는 동안 목록이 계속 바뀜. 멎은 뒤 격자 자리를 누름(위쪽 안내가 있든 없든 사진)
        sleep(4)
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.17, dy: 0.42)).tap()
        let photo = app.images["vehicle-photo"]
        wait(photo, "고른 사진이 그림 대신 보여야 함", timeout: 20)
        XCTAssertFalse(app.images["car-stage"].exists, "사진이 있으면 그림은 없어야 함")
        sleep(1)
        shot("vehicle-photo")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        openVehicle()
        wait(photo, "다시 열어도 사진")
        tap(app.buttons["사진 지우기"].firstMatch, "사진 지우기")
        tap(app.buttons["삭제"].firstMatch, "묻는 창의 삭제")
        wait(app.images["car-stage"], "지우면 그림으로")

        let row = app.buttons.matching(NSPredicate(format: "label CONTAINS '31,000' AND label CONTAINS '40'")).firstMatch
        tap(app.buttons.matching(NSPredicate(format: "label CONTAINS '전체' AND label CONTAINS '보기'")).element(boundBy: 1), "전체 보기")
        wait(row, "목록의 줄")
        row.swipeLeft()
        wait(app.buttons["삭제"].firstMatch, "밀면 삭제")
        sleep(1)
        shot("delete-swipe")
        app.navigationBars.buttons.element(boundBy: 0).tap()

        for _ in 0..<14 where !(row.exists && row.isHittable) { app.swipeUp(velocity: .slow) }
        row.tap()
        wait(app.navigationBars["주유 기록 수정"], "누르면 수정 폼")
        let full = app.switches["가득 채움"].firstMatch
        wait(full, "가득 채움 스위치")
        XCTAssertEqual(full.value as? String, "1", "가득으로 적은 기록")
        shot("toggle-on")
        full.tap()
        XCTAssertEqual(full.value as? String, "0", "누르면 꺼져야 함")
        sleep(1)
        shot("toggle-off")
        app.swipeUp()
        tap(app.buttons["삭제"].firstMatch, "폼 맨 아래 삭제")
        wait(text("이 주유 기록을"), "지우기 전에 물어야 함")
        sleep(1)
        shot("delete-confirm")
        app.buttons.matching(identifier: "삭제").allElementsBoundByIndex.last?.tap()
        XCTAssertTrue(app.navigationBars["주유 기록 수정"].waitForNonExistence(timeout: 10), "지우면 폼이 닫혀야 함")
        XCTAssertTrue(row.waitForNonExistence(timeout: 10), "지운 줄이 사라져야 함")
    }

    func test4_설정을_바꾸면_화면이_따라오고_로그아웃된다() {
        launchLoggedIn()
        wait(text("31,000"), "홈의 주행거리")
        shot("home")
        app.tabBars.buttons["내 정보"].tap()
        shot("profile")
        tap(app.buttons.matching(NSPredicate(format: "label CONTAINS '언어'")).firstMatch, "언어 고르기")
        tap(app.buttons["English"].firstMatch, "English")
        wait(app.tabBars.buttons["Home"], "저장 버튼 없이 탭 이름이 영어로")
        app.tabBars.buttons["Home"].tap()
        shot("home-english")
        app.tabBars.buttons["Profile"].exists ? app.tabBars.buttons["Profile"].tap() : app.tabBars.buttons.element(boundBy: 2).tap()
        tap(app.buttons.matching(NSPredicate(format: "label CONTAINS 'Language'")).firstMatch, "Language")
        tap(app.buttons["한국어"].firstMatch, "한국어")
        wait(app.tabBars.buttons["홈"], "다시 한국어")
        logOut()
        wait(app.secureTextFields.firstMatch, "로그인 화면으로")
    }

    func test5_지출과_일정을_적고_했음을_누른다() {
        launchLoggedIn()
        openVehicle()
        tap(app.buttons["지출 기록하기"].firstMatch, "지출 기록하기")
        fill(field("금액"), "12000")
        app.navigationBars.buttons["저장"].tap()
        XCTAssertTrue(app.navigationBars["지출 기록"].waitForNonExistence(timeout: 10), "저장하면 닫혀야 함")

        raise(app.buttons["일정 추가"].firstMatch)
        tap(app.buttons["일정 추가"].firstMatch, "일정 추가")
        wait(app.navigationBars["일정 추가"], "일정 폼")
        shot("renewal-form")
        app.navigationBars.buttons["저장"].tap()
        XCTAssertTrue(app.navigationBars["일정 추가"].waitForNonExistence(timeout: 10), "저장하면 닫혀야 함")
        wait(text("보험 만기"), "일정이 생겨야 함")
        raise(app.buttons["했음"].firstMatch)
        tap(app.buttons["했음"].firstMatch, "했음")
        // 기본 종류는 보험 만기, 12개월마다. 오늘 마감이 한 해 뒤로
        let year = Calendar(identifier: .gregorian).component(.year, from: Date()) + 1
        wait(text("마감 \(year)."), "다음 마감으로 넘어가야 함")
        shot("renewal-done")
        let expense = text("12,000원")
        raise(expense)
        tap(expense, "지출 줄")
        wait(app.navigationBars["지출 기록 수정"], "누르면 수정 폼")
        app.navigationBars.buttons["취소"].tap()
    }

    func test5_연간_리포트를_본다() {
        launchLoggedIn()
        openVehicle()
        tap(app.buttons.matching(NSPredicate(format: "label CONTAINS '리포트 보기'")).firstMatch, "리포트 보기")
        wait(text("년 차량 리포트"), "리포트 화면")
        wait(text("엔진오일"), "그 해의 정비")
        sleep(1)
        shot("report-top")
        app.swipeUp()
        sleep(1)
        shot("report-bottom")
    }

    func test5_카카오를_연결하고_끊는다() {
        launchLoggedIn()
        app.tabBars.buttons["내 정보"].tap()
        tap(app.buttons["카카오 로그인"].firstMatch, "카카오 로그인")
        let secret = app.secureTextFields.firstMatch
        wait(secret, "연결 전에 비밀번호를 물어야 함")
        shot("kakao-link")
        secret.tap()
        secret.typeText("wrong-password")
        app.buttons["카카오 연결하기"].tap()
        wait(text("현재 비밀번호가 올바르지"), "카카오에 가기 전에 틀린 비밀번호를 알려야 함")

        secret.tap()
        secret.typeText(password)
        app.buttons["카카오 연결하기"].tap()
        allowLoginWindow()
        wait(text("카카오를\u{00A0}연결했습니다"), "연결됐다고 알려야 함")
        // 로그인 창과 키보드가 다 내려간 뒤
        sleep(1)
        shot("kakao-linked")

        secret.tap()
        secret.typeText(password)
        app.buttons["연결 끊기"].tap()
        wait(text("카카오 연결을\u{00A0}끊었습니다"), "끊었다고 알려야 함")
    }

    func test5_캐릭터가_지난_정비를_꺼내고_바로_적는다() {
        launchLoggedIn()
        openVehicle()
        // 앞 시험이 정한 주기(31,000 + 8,000)를 넘김
        app.navigationBars.buttons["더 보기"].tap()
        app.buttons["주행거리 갱신"].firstMatch.tap()
        fill(field("계기판 주행거리"), "40000")
        app.navigationBars.buttons["저장"].tap()
        wait(text("40,000"), "주행거리가 올라야 함")

        app.tabBars.buttons["홈"].tap()
        wait(text("엔진오일, 할 때가"), "가장 급한 정비를 말해야 함")
        wait(text("1,000km 지남"), "얼마나 지났는지")
        shot("companion-overdue")
        tap(app.buttons["엔진오일 기록하기"].firstMatch, "기록 버튼")
        let save = app.navigationBars.buttons["저장"]
        wait(save, "정비 폼이 열려야 함")
        // 종류를 고르기 전에는 저장이 꺼져 있음
        XCTAssertTrue(save.isEnabled, "종류가 골라져 있어야 함")
        shot("companion-form")
        save.tap()
        XCTAssertTrue(save.waitForNonExistence(timeout: 10), "저장하면 폼이 닫혀야 함")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        wait(text("급한 정비가"), "적고 돌아오면 급한 것이 없어야 함")
        shot("companion-happy")
    }

    func test6_차량을_지우고_탈퇴한다() {
        launchLoggedIn()
        openVehicle()
        app.navigationBars.buttons["더 보기"].tap()
        app.buttons["차량 삭제"].firstMatch.tap()
        wait(text("이 차량을 삭제할까요?"), "지우기 전에 물어야 함")
        app.buttons.matching(identifier: "차량 삭제").allElementsBoundByIndex.last { $0.isHittable }?.tap()
        wait(text("아직 등록된 차량이 없습니다"), "목록이 비어야 함")
        wait(app.buttons["첫 차량 등록하기"].firstMatch, "탭 바 위 버튼도 등록으로")

        app.tabBars.buttons["내 정보"].tap()
        tap(app.buttons["회원 탈퇴"].firstMatch, "회원 탈퇴")
        let secret = app.secureTextFields.firstMatch
        wait(secret, "비밀번호 칸")
        secret.tap()
        secret.typeText(password)
        app.buttons["탈퇴하기"].tap()
        let ask = app.alerts.firstMatch
        wait(ask, "한 번 더 물어야 함")
        shot("withdraw-confirm")
        ask.buttons["취소"].tap()
        wait(app.buttons["탈퇴하기"].firstMatch, "취소하면 그대로")
        app.buttons["탈퇴하기"].tap()
        wait(ask, "다시 물어야 함")
        ask.buttons["탈퇴"].tap()
        wait(text("탈퇴했습니다"), "로그인 화면에서 알려야 함")
    }

    func test7_카카오로_가입하고_다시_들어온다() throws {
        app.launch()
        if app.tabBars.buttons["내 정보"].waitForExistence(timeout: 5) { logOut() }
        let kakao = app.buttons["카카오 로그인"].firstMatch
        wait(kakao, "로그인 화면의 카카오 버튼")
        shot("kakao-login")
        tap(kakao, "카카오 로그인")
        allowLoginWindow()
        let nickname = app.textFields["닉네임"].firstMatch
        wait(nickname, "처음 온 사람은 닉네임을 정해야 함")
        shot("kakao-nickname")
        nickname.tap()
        nickname.typeText("카카오차주")
        app.buttons["가입 완료"].tap()
        wait(app.tabBars.buttons["홈"], "가입하면 바로 로그인", timeout: 15)

        app.tabBars.buttons["내 정보"].tap()
        tap(app.buttons["회원 탈퇴"].firstMatch, "회원 탈퇴")
        wait(text("본인 확인에 비밀번호가"), "비밀번호가 없으면 정하는 길을 보여야 함")
        shot("kakao-set-password")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        // 내려온 자리라 탭 바가 접혀 있음. logOut() 대신 보이는 버튼을 바로
        tap(app.buttons["로그아웃"].firstMatch, "로그아웃")

        tap(kakao, "카카오 로그인")
        allowLoginWindow()
        wait(app.tabBars.buttons["홈"], "두 번째부터는 바로 로그인", timeout: 15)

        // 링크를 다른 기기에서 열어 비밀번호를 정함. 앱은 아무것도 누르지 않아도 로그인 화면으로
        app.tabBars.buttons["내 정보"].tap()
        tap(app.buttons["비밀번호 정하기"].firstMatch, "비밀번호 정하기")
        tap(app.buttons["비밀번호 정하는 링크 받기"].firstMatch, "링크 받기")
        wait(text("링크를 kakao-"), "보냈다고 알려야 함")
        // 시험 함수를 async 로 만들면 실패했을 때 끝나지 않고 멈춰 있음
        let done = expectation(description: "비밀번호 정함")
        var status = 0
        Task {
            status = (try? await setPasswordElsewhere("brand-new-7305")) ?? 0
            done.fulfill()
        }
        wait(for: [done], timeout: 20)
        XCTAssertEqual(status, 204, "비밀번호가 정해져야 함")
        wait(text("새 비밀번호로 로그인해"), "정한 것을 스스로 알아채야 함", timeout: 12)
        XCTAssertEqual(app.textFields.firstMatch.value as? String, "kakao-\(email)", "주소가 채워져 있어야 함")
        shot("kakao-password-set")
        let secret = app.secureTextFields.firstMatch
        secret.tap()
        secret.typeText("brand-new-7305")
        app.buttons["로그인"].firstMatch.tap()
        let later = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["나중에"]
        if later.waitForExistence(timeout: 3) { later.tap() }
        wait(app.tabBars.buttons["홈"], "새 비밀번호로 들어가야 함", timeout: 15)
    }

    /// 서버 로그의 재설정 링크로 비밀번호를 정함. 앱과 쿠키를 나누지 않아 다른 기기와 같음
    private func setPasswordElsewhere(_ newPassword: String) async throws -> Int {
        let server = try XCTUnwrap(env["ODOLOG_TEST_SERVER"])
        let log = try XCTUnwrap(env["ODOLOG_TEST_LOG"])
        var token: String?
        for _ in 0..<20 where token == nil {
            try await Task.sleep(for: .milliseconds(500))
            let line = try String(contentsOfFile: log, encoding: .utf8).split(separator: "\n").last { $0.contains("재설정 링크") }
            token = line?.split(separator: "=").last.map(String.init)
        }
        let session = URLSession(configuration: .ephemeral)
        var status = 0
        // 첫 요청은 CSRF 쿠키를 받아 옴
        for _ in 0..<2 {
            var request = URLRequest(url: try XCTUnwrap(URL(string: server + "/api/users/password-reset")))
            request.httpMethod = "PATCH"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let csrf = session.configuration.httpCookieStorage?.cookies?.first { $0.name == "XSRF-TOKEN" }
            request.setValue(csrf?.value, forHTTPHeaderField: "X-XSRF-TOKEN")
            request.httpBody = try JSONEncoder().encode(["token": XCTUnwrap(token), "newPassword": newPassword])
            status = (try await session.data(for: request).1 as? HTTPURLResponse)?.statusCode ?? 0
        }
        return status
    }

    func test8_카카오_창을_취소해도_다시_열린다() {
        app.launch()
        if app.tabBars.buttons["내 정보"].waitForExistence(timeout: 5) { logOut() }
        let cancel = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["취소"]
        for (screen, title) in [("로그인", "카카오 로그인"), ("회원가입", "카카오로 시작하기")] {
            if screen == "회원가입" { tap(app.buttons["계정이 없으신가요? 회원가입"].firstMatch, "회원가입") }
            for attempt in 1...3 {
                tap(app.buttons[title].firstMatch, "\(title) 버튼")
                wait(cancel, "\(screen) 화면에서 \(attempt)번째 누름에도 창이 떠야 함", timeout: 5)
                cancel.tap()
                XCTAssertTrue(cancel.waitForNonExistence(timeout: 5), "취소하면 창이 닫혀야 함")
            }
            // 닫히는 것을 기다리지 않고 바로 다시
            for _ in 1...3 {
                app.buttons[title].firstMatch.tap()
                wait(cancel, "\(screen) 화면에서 바로 다시 눌러도 창이 떠야 함", timeout: 5)
                cancel.tap()
            }
        }
    }

    func test9_구글로_가입하고_다시_들어온다() {
        app.launch()
        if app.tabBars.buttons["내 정보"].waitForExistence(timeout: 5) { logOut() }
        let google = app.buttons["Google 계정으로 로그인"].firstMatch
        wait(google, "로그인 화면의 구글 버튼")
        shot("google-login")
        // 가입 여부를 가려 말하지 않는 안내
        fill(app.textFields.firstMatch, "nobody@odolog.com")
        let secret = app.secureTextFields.firstMatch
        secret.tap()
        secret.typeText("wrong-password")
        app.buttons["로그인"].firstMatch.tap()
        wait(text("카카오 또는 구글로 가입했다면"), "켜진 두 곳을 모두 안내해야 함")

        tap(google, "Google 계정으로 로그인")
        allowLoginWindow()
        let nickname = app.textFields["닉네임"].firstMatch
        wait(nickname, "처음 온 사람은 닉네임을 정해야 함")
        nickname.tap()
        nickname.typeText("구글차주")
        app.buttons["가입 완료"].tap()
        wait(app.tabBars.buttons["홈"], "가입하면 바로 로그인", timeout: 15)

        app.tabBars.buttons["내 정보"].tap()
        tap(app.buttons["구글 로그인"].firstMatch, "내 정보의 구글 로그인")
        wait(text("구글 계정과 연결되어"), "구글로 가입했으니 연결돼 있어야 함")
        wait(text("비밀번호가 없어 연결을"), "비밀번호가 없으면 끊기 대신 이유를")
        shot("google-linked")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        tap(app.buttons["카카오 로그인"].firstMatch, "내 정보의 카카오 로그인")
        wait(text("연결하면 카카오 버튼으로도"), "카카오는 연결돼 있지 않아야 함")
        wait(app.buttons["비밀번호 정하기"].firstMatch, "넣을 비밀번호가 없으니 정하는 길")
        app.navigationBars.buttons.element(boundBy: 0).tap()

        tap(app.buttons["로그아웃"].firstMatch, "로그아웃")
        tap(google, "Google 계정으로 로그인")
        allowLoginWindow()
        wait(app.tabBars.buttons["홈"], "두 번째부터는 바로 로그인", timeout: 15)
    }

    /// "로그인하려고 합니다" 를 묻는 시스템 창. 대역이라 그쪽 화면 없이 바로 돌아옴
    private func allowLoginWindow() {
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["계속"]
        if allow.waitForExistence(timeout: 8) { allow.tap() }
    }

    private func openVehicle() {
        app.tabBars.buttons["차량"].tap()
        let vehicle = text("12가3456")
        wait(vehicle, "차량 목록")
        vehicle.tap()
        wait(app.buttons["주유 기록하기"].firstMatch, "차량 상세")
    }

    private func logOut() {
        app.tabBars.buttons["내 정보"].tap()
        tap(app.buttons["로그아웃"].firstMatch, "로그아웃")
        let confirm = app.buttons.matching(identifier: "로그아웃")
        if confirm.count > 1 { confirm.allElementsBoundByIndex.last?.tap() }
    }
}
