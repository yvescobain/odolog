import Foundation

/// 모델명으로 차 종류 짐작. 웹 bodyType.ts 의 사본, 이름 목록은 car.json
nonisolated struct BodyTypeGuess: Sendable {
    /// 화면에 놓는 순서(웹 BODY_TYPES)
    static let all = ["COMPACT", "HATCHBACK", "SEDAN", "COUPE", "SUV", "VAN", "PICKUP", "TRUCK"]
    static let shared = BodyTypeGuess(.shared)

    private struct Name: Sendable {
        let bodyType: String
        let name: String
        /// 띄어쓰기를 뺀 이름. 여럿이 맞으면 긴 이름이 이김
        let joined: String
        let length: Int
    }

    private let names, shapes, makers: [Name]
    private let aliases: [[String]]
    private let codes: [(bodyType: String, pattern: String)]

    init(_ data: CarData) {
        names = Self.sorted(data.names)
        shapes = Self.sorted(data.shapeWords)
        makers = Self.sorted(data.makers)
        aliases = data.aliases
        codes = Self.all.flatMap { type in (data.codes[type] ?? []).map { (type, $0) } }
    }

    /// 긴 이름부터. 길이가 같으면 적힌 순서(웹의 정렬은 순서를 지킴)
    private static func sorted(_ source: [String: [String]]) -> [Name] {
        all.flatMap { type in
            (source[type] ?? []).map { name in
                let joined = name.replacingOccurrences(of: " ", with: "")
                return Name(bodyType: type, name: name, joined: joined, length: joined.utf16.count)
            }
        }
        .enumerated()
        .sorted { ($1.element.length, $0.offset) < ($0.element.length, $1.offset) }
        .map(\.element)
    }

    /// 모델명 안의 이름 → 숫자가 붙는 이름 → 제조사와 이은 이름(푸조 + 308) → 모양을 말하는 낱말(쿠페) → 한 종류만 만드는 회사 순. 모르면 nil
    func callAsFunction(_ modelName: String, manufacturer: String = "") -> String? {
        let model = Self.normalize(modelName)
        guard !model.isEmpty else { return nil }
        let maker = Self.normalize(manufacturer)

        if let found = longest(names, model) { return found }
        // 한글·한자는 아무 데서나 띄어 써서 붙인 꼴도 봄. 영문은 붙이면 낱말 경계가 사라져 안 봄
        if model.range(of: "[a-z0-9]", options: .regularExpression) == nil,
           let found = longest(names, model.replacingOccurrences(of: " ", with: "")) { return found }
        if let found = byCode(model) { return found }
        if let found = withMaker(maker, model) { return found }
        return longest(shapes, model) ?? longest(makers, "\(maker) \(model)")
    }

    /// 소문자, 전각 → 반각, 악센트 제거, 기호는 띄어쓰기, 글자 종류가 바뀌는 자리도 띄움
    static func normalize(_ text: String) -> String {
        text.precomposedStringWithCompatibilityMapping
            .lowercased()
            .decomposedStringWithCanonicalMapping
            .replacing("[\\u0300-\\u036f]", "")
            .precomposedStringWithCanonicalMapping
            .replacing("[^\\p{L}\\p{N}ー]+", " ")
            .replacing("([a-z0-9])(?=[^a-z0-9 ])|([^a-z0-9 ])(?=[a-z0-9])", "$1$2 ")
            .trimmingCharacters(in: .whitespaces)
    }

    /// 맞는 이름 중 가장 긴 것. from(utf16) 뒤까지 걸친 것만
    private func longest(_ list: [Name], _ text: String, from: Int = 0) -> String? {
        let joined = text.replacingOccurrences(of: " ", with: "")
        return list.first { name in
            guard joined.contains(name.joined), let regex = try? NSRegularExpression(pattern: Self.pattern(name.name)) else { return false }
            return regex.matches(in: text, range: NSRange(text.startIndex..., in: text)).contains { $0.range.upperBound > from }
        }?.bodyType
    }

    /// 영문·숫자로 시작하거나 끝나면 거기서 낱말이 끊겨야 함(x3 이 x30 에 맞지 않게). 영문과 숫자 사이는 띄어도 맞음
    private static func pattern(_ name: String) -> String {
        let body = name.replacing("([a-z])(?=[0-9])|([0-9])(?=[a-z])", "$1$2 ")
            .split(separator: " ").joined(separator: " ?")
        let start = name.first.map(isLatin) == true ? "(?<![a-z0-9])" : ""
        let end = name.last.map(isLatin) == true ? "(?![a-z0-9])" : ""
        return start + body + end
    }

    private static func isLatin(_ character: Character) -> Bool {
        ("a"..."z").contains(character) || ("0"..."9").contains(character)
    }

    /// 520d·E 300 처럼 숫자가 붙는 이름. 이웃한 두 낱말을 붙인 것까지 봄
    private func byCode(_ text: String) -> String? {
        let words = text.split(separator: " ").map(String.init)
        let candidates = words + zip(words, words.dropFirst()).map { $0 + $1 }
        return codes.first { code in
            candidates.contains { $0.range(of: code.pattern, options: .regularExpression) != nil }
        }?.bodyType
    }

    /// 제조사와 이은 이름. 회사 이름은 나라마다 달라 목록의 표기로 바꾼 것도 봄
    private func withMaker(_ maker: String, _ model: String) -> String? {
        guard !maker.isEmpty else { return nil }
        let alias = aliases.reduce(maker) { $0.replacingOccurrences(of: $1[0], with: $1[1]) }
        for name in alias == maker ? [maker] : [maker, alias] {
            if let found = longest(names, "\(name) \(model)", from: name.utf16.count) { return found }
        }
        return nil
    }
}

private extension String {
    /// 정규식 바꾸기
    nonisolated func replacing(_ pattern: String, _ template: String) -> String {
        replacingOccurrences(of: pattern, with: template, options: .regularExpression)
    }
}
