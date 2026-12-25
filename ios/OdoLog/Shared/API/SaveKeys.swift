import Foundation

/// 새 기록에 붙이는 번호(웹 useSaveKeys). 답을 못 받아 다시 보내도 서버가 같은 기록으로 알아봄
/// 내용이 같을 때만 같은 번호. 고친 뒤에는 새 기록
struct SaveKeys {
    private var keys: [Data: String] = [:]

    mutating func key(for request: some Encodable) -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        let content = (try? encoder.encode(request)) ?? Data()
        if let known = keys[content] { return known }
        let key = UUID().uuidString
        keys[content] = key
        return key
    }
}
