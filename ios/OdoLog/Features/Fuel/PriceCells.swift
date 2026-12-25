import Foundation

/// 주유 폼의 세 칸(양·금액·단가). 마지막에 직접 적은 두 칸으로 나머지를 계산(웹 priceCells.ts 의 사본)
/// 단가는 계산용이라 저장하지 않음
struct PriceCells: Equatable {
    enum Cell: CaseIterable { case volume, cost, price }

    /// 칸마다 계산한 값의 소수 자리
    struct Digits {
        let volume: Int
        let cost: Int
        let price: Int

        /// 충전 단가는 원화도 소수(324.4원), 달러는 센트보다 한 자리 더(3.459)
        init(currency: String, isCharge: Bool) {
            let minor = Money.fractionDigits(currency)
            volume = 2
            cost = minor
            price = minor > 0 || isCharge ? minor + 1 : 0
        }

        subscript(_ cell: Cell) -> Int {
            switch cell {
            case .volume: return volume
            case .cost: return cost
            case .price: return price
            }
        }
    }

    private(set) var volume = ""
    private(set) var cost = ""
    private(set) var price = ""
    /// 직접 적은 칸. 최근 순으로 둘까지
    private var typed: [Cell] = []

    /// 비운 칸은 되채우지 않음. 모르는 값으로 두려는 것일 수 있음
    mutating func edit(_ cell: Cell, _ text: String, digits: Digits) {
        // 칸을 누르기만 해도 같은 글자로 불림. 그때 계산한 값을 직접 적은 것으로 보면 안 됨
        guard text != self[cell] else { return }
        typed.removeAll { $0 == cell }
        if !text.isEmpty { typed = Array(([cell] + typed).prefix(2)) }
        self[cell] = text

        for auto in Cell.allCases where auto != cell && !typed.contains(auto) {
            self[auto] = typed.count == 2 ? calculate(auto, digits: digits[auto]) : ""
        }
    }

    subscript(_ cell: Cell) -> String {
        get {
            switch cell {
            case .volume: return volume
            case .cost: return cost
            case .price: return price
            }
        }
        set {
            switch cell {
            case .volume: volume = newValue
            case .cost: cost = newValue
            case .price: price = newValue
            }
        }
    }

    /// 0 으로 나누기·0 이하의 양은 빈 칸
    private func calculate(_ target: Cell, digits: Int) -> String {
        let volume = NumberInput.parse(volume) ?? 0
        let cost = NumberInput.parse(cost) ?? 0
        let price = NumberInput.parse(price) ?? 0
        let value: Double = switch target {
        case .volume: cost / price
        case .cost: volume * price
        case .price: cost / volume
        }
        guard value.isFinite, value < 1e12 else { return "" }
        let text = NumberInput.text(value, digits: digits)
        if target == .volume, (NumberInput.parse(text) ?? 0) <= 0 { return "" }
        return text
    }
}
