import Foundation

/// 차 한 종류의 치수(m). x 는 앞이 +, y 는 바닥이 0, z 는 좌우. 뜻은 웹 carShapes.ts
nonisolated struct CarShape: Decodable, Sendable {
    struct Cabin: Decodable, Sendable {
        let y0, height, peak, curve: Double
        let frontBase, frontTop, rearBase, rearTop: Double
        let baseHalfWidth, topHalfWidth: Double
    }

    struct SideGlass: Decodable, Sendable {
        let rear, front, bottom, top: Double
        let pillars: [Double]
    }

    struct Doors: Decodable, Sendable {
        let front, middle: Double
        let rear: Double?
        let cut, handleY: Double
    }

    let length, width: Double
    let wheels: [Double]
    let wheelRadius, archRadius: Double
    let top, bottom: [[Double]]
    let cabin: Cabin
    let sideGlass: SideGlass
    let rearGlassBottom: Double
    let doors: Doors
    let crease: [Double]
    let frontLampY, rearLampY, bumperY: Double
    let glassRoof: [Double]?
    let bed: [Double]?
    let bedWall: Double?
}

/// Resources/car.json. 웹에서 뽑은 것이라 손으로 고치지 않음(frontend 의 node tools/ios-car.mjs)
nonisolated struct CarData: Decodable, Sendable {
    let shapes: [String: CarShape]
    let names, shapeWords, makers: [String: [String]]
    let aliases: [[String]]
    let codes: [String: [String]]
    let shader: String

    /// 처음 쓸 때 한 번. 앱에 든 파일이라 없으면 만든 쪽의 실수
    static let shared: CarData = {
        guard let url = Bundle.main.url(forResource: "car", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode(CarData.self, from: data)
        else { fatalError("car.json") }
        return decoded
    }()
}
