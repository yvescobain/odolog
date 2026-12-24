import Foundation

/// 서버 오류 본문. 백엔드 ErrorResponse 대응
nonisolated struct ErrorResponse: Decodable {
    let code: String?
    let message: String?
    let field: String?
    let retryAfterMinutes: Int?
}

/// 요청 실패. 서버에 닿지 못한 경우와 서버가 거절한 경우 구분
enum APIError: Error {
    /// 보냈지만 답을 못 받음(시간 초과·연결 끊김). 서버에 닿았는지 모름
    case network
    /// 기기를 떠나지 못함(연결 없음·서버에 접속 불가). 서버에 닿지 않은 것이 확실
    case offline
    /// 화면을 떠나 취소된 요청. 사용자에게 보이지 않음
    case cancelled
    case server(status: Int, body: ErrorResponse?)

    var status: Int? {
        if case let .server(status, _) = self { return status }
        return nil
    }

    var code: String? {
        if case let .server(_, body) = self { return body?.code }
        return nil
    }

    /// 서버에 닿지 못한 실패. 마지막으로 받은 값으로 화면을 그릴 때
    var isConnectionProblem: Bool {
        switch self {
        case .network, .offline: return true
        default: return false
        }
    }

    /// 화면 문구. 서버 message 는 한국어 원문이라 쓰지 않고 code 로 고름(규칙 16)
    var displayMessage: String {
        switch self {
        case .network, .offline, .cancelled:
            return String(localized: "서버에 연결하지 못했습니다.\n인터넷 연결을 확인하고 다시 시도해\u{00A0}주세요.", bundle: .app)
        case let .server(status, body):
            if let code = body?.code, let message = Self.message(code: code, body: body) {
                return message
            }
            return status >= 500
                ? String(localized: "서버에서 요청을 처리하지\u{00A0}못했습니다.\n잠시 후 다시 시도해\u{00A0}주세요.", bundle: .app)
                : String(localized: "요청에 실패했습니다 (HTTP \(status))", bundle: .app)
        }
    }

    // 웹 사전 errors.codes 와 같은 문구
    private static func message(code: String, body: ErrorResponse?) -> String? {
        let field = body?.field.map(fieldName) ?? String(localized: "입력", bundle: .app)
        let minutes = body?.retryAfterMinutes ?? 10
        switch code {
        case "VALIDATION_FAILED": return String(localized: "\(field) 값을 다시 확인해\u{00A0}주세요.", bundle: .app)
        case "MALFORMED_BODY": return String(localized: "\(field) 값의 형식이 올바르지\u{00A0}않습니다.", bundle: .app)
        case "INVALID_PARAMETER": return String(localized: "\(field) 값이 올바르지\u{00A0}않습니다.", bundle: .app)
        case "INVALID_SORT": return String(localized: "정렬할 수 없는\u{00A0}항목입니다.", bundle: .app)
        case "FUTURE_DATE": return String(localized: "오늘 이후 날짜는 입력할 수\u{00A0}없습니다.", bundle: .app)
        case "UNSUPPORTED_TIME_ZONE": return String(localized: "지원하지 않는 시간대입니다.", bundle: .app)
        case "UNSUPPORTED_CURRENCY": return String(localized: "지원하지 않는 통화입니다.", bundle: .app)
        case "SAME_EMAIL": return String(localized: "지금 쓰는 이메일 주소와\u{00A0}같습니다.", bundle: .app)
        case "SHARE_SELF": return String(localized: "자기 차는 자신에게 공유할 수\u{00A0}없습니다.", bundle: .app)
        case "SAME_PASSWORD": return String(localized: "새 비밀번호가 현재 비밀번호와\u{00A0}같습니다.", bundle: .app)
        case "COMMON_PASSWORD": return String(localized: "너무 흔한 비밀번호입니다.\n다른 것으로 정해\u{00A0}주세요.", bundle: .app)
        case "IMPORT_TOO_LARGE":
            return String(localized: "파일이 너무 큽니다.\n한 번에 차량 50대, 차량당 정비·주유 각 5,000건, 모두 합쳐 기록 20,000건까지 가져올 수\u{00A0}있습니다.", bundle: .app)
        case "PHOTO_INVALID": return String(localized: "사진 형식이 올바르지\u{00A0}않습니다.", bundle: .app)
        case "PHOTO_TOO_LARGE": return String(localized: "사진이 너무 큽니다.\n한 장에 2MB까지입니다.", bundle: .app)
        case "BAD_REQUEST": return String(localized: "잘못된 요청입니다.", bundle: .app)
        case "LOGIN_REQUIRED": return String(localized: "로그인이 필요합니다.", bundle: .app)
        case "LOGIN_FAILED": return String(localized: "이메일 또는 비밀번호가 올바르지\u{00A0}않습니다.", bundle: .app)
        case "WRONG_PASSWORD": return String(localized: "현재 비밀번호가 올바르지\u{00A0}않습니다.", bundle: .app)
        case "RESET_LINK_INVALID": return String(localized: "링크가 만료되었거나 이미\u{00A0}사용되었습니다.\n다시 요청해 주세요.", bundle: .app)
        case "SIGNUP_LINK_INVALID": return String(localized: "가입 링크가 만료되었거나 이미\u{00A0}사용되었습니다.\n다시 가입해 주세요.", bundle: .app)
        case "EMAIL_CHANGE_LINK_INVALID": return String(localized: "주소 변경 링크가 만료되었거나 이미\u{00A0}사용되었습니다.\n내 정보에서 다시 요청해\u{00A0}주세요.", bundle: .app)
        case "SHARE_LINK_INVALID": return String(localized: "공유 초대 링크가 만료되었거나 이미\u{00A0}사용되었습니다.", bundle: .app)
        case "FORBIDDEN": return String(localized: "권한이 없습니다.", bundle: .app)
        case "CSRF_REJECTED": return String(localized: "요청을 확인할 수\u{00A0}없습니다.\n앱을 다시 열고 시도해\u{00A0}주세요.", bundle: .app)
        case "VEHICLE_NOT_FOUND": return String(localized: "존재하지 않는 차량입니다.", bundle: .app)
        case "MAINTENANCE_RECORD_NOT_FOUND": return String(localized: "존재하지 않는 정비\u{00A0}이력입니다.", bundle: .app)
        case "FUEL_RECORD_NOT_FOUND": return String(localized: "존재하지 않는 주유\u{00A0}기록입니다.", bundle: .app)
        case "EXPENSE_NOT_FOUND": return String(localized: "존재하지 않는 지출\u{00A0}기록입니다.", bundle: .app)
        case "RENEWAL_NOT_FOUND": return String(localized: "존재하지 않는\u{00A0}일정입니다.", bundle: .app)
        case "SERVICE_TYPE_NOT_FOUND": return String(localized: "존재하지 않는 정비\u{00A0}종류입니다.", bundle: .app)
        case "PHOTO_NOT_FOUND": return String(localized: "존재하지 않는 사진입니다.", bundle: .app)
        case "SHARE_NOT_FOUND": return String(localized: "이미 거둔 공유입니다.", bundle: .app)
        case "NOT_FOUND": return String(localized: "요청한 주소를 찾을 수\u{00A0}없습니다.", bundle: .app)
        case "METHOD_NOT_ALLOWED": return String(localized: "허용되지 않는 요청\u{00A0}방식입니다.", bundle: .app)
        case "UNSUPPORTED_MEDIA_TYPE": return String(localized: "지원하지 않는 요청\u{00A0}형식입니다.", bundle: .app)
        case "PAYLOAD_TOO_LARGE": return String(localized: "보낸 내용이 너무\u{00A0}큽니다.\n파일 크기를 확인해\u{00A0}주세요.", bundle: .app)
        case "EMAIL_DUPLICATE": return String(localized: "이미 가입된 이메일입니다.", bundle: .app)
        case "PLATE_DUPLICATE": return String(localized: "이미 등록하신 차량\u{00A0}번호입니다.", bundle: .app)
        case "SERVICE_TYPE_DUPLICATE": return String(localized: "이미 같은 이름의 정비 종류가\u{00A0}있습니다.", bundle: .app)
        case "PHOTO_LIMIT": return String(localized: "기록 하나에 사진은 3장까지입니다.", bundle: .app)
        case "PHOTO_TOTAL_LIMIT": return String(localized: "사진은 계정 하나에 500장까지입니다.\n오래된 사진을 지운 뒤 다시 붙여\u{00A0}주세요.", bundle: .app)
        case "SERVICE_TYPE_LIMIT": return String(localized: "정비 종류는 200개까지 만들 수\u{00A0}있습니다.", bundle: .app)
        case "SHARE_MEMBER_LIMIT": return String(localized: "차 한 대는 10명까지 함께 쓸 수\u{00A0}있습니다.", bundle: .app)
        case "ODOMETER_DECREASE": return String(localized: "주행거리는 줄어들 수\u{00A0}없습니다.", bundle: .app)
        case "DUPLICATE_VALUE": return String(localized: "이미 등록된 값입니다.\n새로고침 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "CONCURRENT_UPDATE": return String(localized: "다른 곳에서 먼저\u{00A0}바뀌었습니다.\n새로고침 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "TOO_MANY_LOGIN_ATTEMPTS": return String(localized: "로그인 시도가 너무\u{00A0}많습니다.\n\(minutes)분 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "TOO_MANY_SIGNUP_ATTEMPTS": return String(localized: "회원가입 시도가 너무\u{00A0}많습니다.\n\(minutes)분 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "TOO_MANY_RESET_REQUESTS": return String(localized: "비밀번호 재설정 요청이 너무\u{00A0}많습니다.\n\(minutes)분 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "TOO_MANY_PASSWORD_ATTEMPTS": return String(localized: "비밀번호를 너무 많이\u{00A0}틀렸습니다.\n\(minutes)분 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "TOO_MANY_EMAIL_CHANGE_REQUESTS": return String(localized: "이메일 변경 요청이 너무\u{00A0}많습니다.\n\(minutes)분 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "TOO_MANY_SHARE_INVITES": return String(localized: "공유 초대가 너무\u{00A0}많습니다.\n\(minutes)분 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "SHARE_INVITE_DAILY_LIMIT": return String(localized: "공유 초대는 하루 30통까지 보낼 수\u{00A0}있습니다.\n내일 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "MAIL_RESEND_WAIT": return String(localized: "방금 메일을 요청했습니다.\n1분 뒤 다시 시도해\u{00A0}주세요.\n스팸함도 확인해\u{00A0}주세요.", bundle: .app)
        case "MAIL_REQUEST_DAILY_LIMIT": return String(localized: "요청이 너무\u{00A0}많습니다.\n내일 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "MAIL_DAILY_LIMIT": return String(localized: "지금은 메일을 보낼 수\u{00A0}없습니다.\n내일 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "SAVE_FAILED": return String(localized: "저장하지 못했습니다.\n잠시 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        case "SERVER_ERROR": return String(localized: "서버에서 요청을 처리하지\u{00A0}못했습니다.\n잠시 후 다시 시도해\u{00A0}주세요.", bundle: .app)
        default: return nil
        }
    }

    /// 서버가 알려준 칸 이름 → 화면 이름
    private static func fieldName(_ field: String) -> String {
        switch field {
        case "email": return String(localized: "이메일", bundle: .app)
        case "newEmail": return String(localized: "새 이메일 주소", bundle: .app)
        case "password", "newPassword": return String(localized: "비밀번호", bundle: .app)
        case "currentPassword": return String(localized: "현재 비밀번호", bundle: .app)
        case "nickname": return String(localized: "닉네임", bundle: .app)
        case "plateNumber": return String(localized: "차량 번호", bundle: .app)
        case "manufacturer": return String(localized: "제조사", bundle: .app)
        case "modelName": return String(localized: "모델명", bundle: .app)
        case "modelYear": return String(localized: "연식", bundle: .app)
        case "odometer", "serviceOdometer": return String(localized: "주행거리", bundle: .app)
        case "cost", "totalCost": return String(localized: "금액", bundle: .app)
        case "liters": return String(localized: "주유량", bundle: .app)
        case "serviceDate", "fueledAt": return String(localized: "날짜", bundle: .app)
        case "description", "memo": return String(localized: "메모", bundle: .app)
        case "intervalKm", "intervalMonths": return String(localized: "주기", bundle: .app)
        case "dueDate": return String(localized: "마감일", bundle: .app)
        case "name": return String(localized: "이름", bundle: .app)
        case "repeatMonths": return String(localized: "반복", bundle: .app)
        case "customTypeId": return String(localized: "정비 종류", bundle: .app)
        default: return field
        }
    }
}
