import Foundation
import simd

/// 차 한 대의 그물. 웹 carMesh.ts 의 사본(치수는 car.json 하나)
nonisolated struct CarMesh: Sendable {
    /// 재질 번호. 셰이더의 uMaterial 과 같은 값
    enum Material: Int32 {
        case body, cabin, tire, metal, plastic, paint, shadow, void, brake
    }

    struct Part: Sendable {
        var positions: [SIMD3<Float>] = []
        var normals: [SIMD3<Float>] = []
        /// 모서리를 둥글린 상자 위의 자리(-1~1)
        var params: [SIMD3<Float>] = []
        var indices: [UInt32] = []

        mutating func append(_ other: Part) {
            let base = UInt32(positions.count)
            positions += other.positions
            normals += other.normals
            params += other.params
            indices += other.indices.map { $0 + base }
        }
    }

    typealias Vec = SIMD3<Double>

    /// 재질마다 하나. 그림자가 맨 앞(비쳐 보이는 것은 이것뿐이라 먼저 그림)
    private(set) var parts: [(material: Material, part: Part)] = []

    init(_ car: CarShape) {
        let x = Float(car.length / 2 + 0.95)
        add(.shadow, Part(
            positions: [[-x, 0, -2], [x, 0, -2], [x, 0, 2], [-x, 0, 2]],
            normals: Array(repeating: [0, 1, 0], count: 4),
            params: Array(repeating: .zero, count: 4),
            indices: [0, 1, 2, 0, 2, 3]
        ))
        add(.body, Self.lowerBody(car))
        add(.cabin, Self.cabin(car.cabin))
        for wheelX in car.wheels {
            for side in [1.0, -1.0] { addWheel(car, x: wheelX, side: side) }
        }
        addMirrors(car)
        addBedWalls(car)
        // 바퀴 자리로 반대편이 비쳐 보이지 않게 막는 속
        add(.void, Self.block([0, 0.52, 0], [car.length / 2 - 0.42, 0.24, car.width / 2 - 0.36], sharpness: 8, cells: 4))
    }

    private mutating func add(_ material: Material, _ part: Part) {
        if let index = parts.firstIndex(where: { $0.material == material }) {
            parts[index].part.append(part)
        } else {
            parts.append((material, part))
        }
    }

    // MARK: 계산 도구

    /// 단조 에르미트 보간. 점 사이에서 출렁이지 않음
    struct Profile {
        private let points: [[Double]]
        private let tangents: [Double]

        init(_ points: [[Double]]) {
            self.points = points
            let slopes = zip(points, points.dropFirst()).map { ($1[1] - $0[1]) / ($1[0] - $0[0]) }
            tangents = points.indices.map { i in
                if i == 0 { return slopes[0] }
                if i == points.count - 1 { return slopes[i - 1] }
                let product = slopes[i - 1] * slopes[i]
                return product <= 0 ? 0 : 2 * product / (slopes[i - 1] + slopes[i])
            }
        }

        func callAsFunction(_ value: Double) -> Double {
            let last = points.count - 1
            let x = min(max(value, points[0][0]), points[last][0])
            var i = 0
            while i < last - 1, x > points[i + 1][0] { i += 1 }
            let h = points[i + 1][0] - points[i][0]
            let t = (x - points[i][0]) / h
            let t2 = t * t
            let t3 = t2 * t
            let start = (2 * t3 - 3 * t2 + 1) * points[i][1] + (t3 - 2 * t2 + t) * h * tangents[i]
            let end = (3 * t2 - 2 * t3) * points[i + 1][1] + (t3 - t2) * h * tangents[i + 1]
            return start + end
        }
    }

    private static func smooth(_ x: Double, _ from: Double, _ to: Double) -> Double {
        let t = min(1, max(0, (x - from) / (to - from)))
        return t * t * (3 - 2 * t)
    }

    private static func bump(_ x: Double, _ width: Double) -> Double {
        exp(-(x / width) * (x / width))
    }

    /// 법선은 이웃 면의 평균. 매끈한 곡면으로 보이게
    private static func finish(_ positions: [Vec], _ params: [SIMD3<Float>], _ indices: [UInt32]) -> Part {
        var normals = [Vec](repeating: .zero, count: positions.count)
        for i in stride(from: 0, to: indices.count, by: 3) {
            let (a, b, c) = (Int(indices[i]), Int(indices[i + 1]), Int(indices[i + 2]))
            let normal = simd_cross(positions[b] - positions[a], positions[c] - positions[a])
            normals[a] += normal
            normals[b] += normal
            normals[c] += normal
        }
        return Part(
            positions: positions.map { SIMD3<Float>($0) },
            // Float 로 줄이면 아주 작은 면의 법선이 0 이 되므로 길이를 맞춘 뒤에
            normals: normals.map { simd_length_squared($0) > 0 ? SIMD3<Float>(simd_normalize($0)) : [0, 1, 0] },
            params: params,
            indices: indices
        )
    }

    /// 모서리를 둥글린 상자를 map 으로 구부린 껍데기. sharpness 가 클수록 각짐
    private static func shell(cells: Int, sharpness: Double, map: (Vec) -> Vec) -> Part {
        var positions: [Vec] = []
        var params: [SIMD3<Float>] = []
        var indices: [UInt32] = []
        var seen: [SIMD3<Int32>: UInt32] = [:]
        // 굽는 모서리 쪽을 촘촘하게
        let spread = (0...cells).map { i in
            let v = 2 * Double(i) / Double(cells) - 1
            return 0.35 * v + 0.65 * sin(v * .pi / 2)
        }

        for axis in 0..<3 {
            for side in [-1.0, 1.0] {
                var grid: [UInt32] = []
                grid.reserveCapacity((cells + 1) * (cells + 1))
                for i in 0...cells {
                    for j in 0...cells {
                        var q = Vec.zero
                        q[axis] = side
                        q[(axis + 1) % 3] = spread[i]
                        q[(axis + 2) % 3] = spread[j]
                        let size = pow(pow(abs(q.x), sharpness) + pow(abs(q.y), sharpness) + pow(abs(q.z), sharpness), 1 / sharpness)
                        q /= size
                        // 여섯 면이 만나는 모서리의 점은 하나로. 법선이 갈라져 금이 보이지 않게
                        let scaled = (q * 1e5).rounded(.toNearestOrAwayFromZero)
                        let key = SIMD3<Int32>(Int32(scaled.x), Int32(scaled.y), Int32(scaled.z))
                        if let known = seen[key] {
                            grid.append(known)
                        } else {
                            let index = UInt32(positions.count)
                            positions.append(map(q))
                            params.append(SIMD3<Float>(q))
                            seen[key] = index
                            grid.append(index)
                        }
                    }
                }
                for i in 0..<cells {
                    for j in 0..<cells {
                        let a = grid[i * (cells + 1) + j]
                        let b = grid[(i + 1) * (cells + 1) + j]
                        let c = grid[(i + 1) * (cells + 1) + j + 1]
                        let d = grid[i * (cells + 1) + j + 1]
                        indices += side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]
                    }
                }
            }
        }
        return finish(positions, params, indices)
    }

    /// 작은 부품. 가운데·반 크기, 필요하면 돌리고(turn) 구부림(bend: 자리, -1~1 자리)
    private static func block(
        _ center: Vec, _ half: Vec, turn: Double = 0, sharpness: Double = 6, cells: Int = 6,
        bend: (Vec, Vec) -> Vec = { p, _ in p }
    ) -> Part {
        let (cosine, sine) = (cos(turn), sin(turn))
        return shell(cells: cells, sharpness: sharpness) { q in
            let p = bend(q * half, q)
            return center + Vec(p.x * cosine - p.y * sine, p.x * sine + p.y * cosine, p.z)
        }
    }

    /// (반지름, 바깥쪽 자리) 단면을 바퀴 축으로 한 바퀴 돌린 것
    private static func lathe(_ section: [(Double, Double)], x: Double, y: Double, side: Double) -> Part {
        let steps = 60
        let rows = section.count
        var positions: [Vec] = []
        var params: [SIMD3<Float>] = []
        var indices: [UInt32] = []
        for i in 0...steps {
            let angle = Double(i) / Double(steps) * .pi * 2
            for (radius, z) in section {
                positions.append([x + cos(angle) * radius, y + sin(angle) * radius, z * side])
                params.append([Float(radius), 0, 0])
            }
        }
        for i in 0..<steps {
            for j in 0..<(rows - 1) {
                let a = UInt32(i * rows + j)
                let b = a + UInt32(rows)
                indices += side > 0 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b + 1, b, a, a + 1, b + 1]
            }
        }
        return finish(positions, params, indices)
    }

    // MARK: 부분

    /// 창 아래의 차체. 바퀴 자리·문 틈·램프는 셰이더가 그림
    private static func lowerBody(_ car: CarShape) -> Part {
        let top = Profile(car.top)
        let bottom = Profile(car.bottom)
        let sill = bottom(0)
        let hood = car.cabin.frontBase
        return shell(cells: 80, sharpness: 9) { q in
            let (a, b, c) = (q.x, q.y, q.z)
            let t = (b + 1) / 2
            let end = abs(a)
            let sign: Double = a > 0 ? 1 : a < 0 ? -1 : 0
            var x = a * car.length / 2
            // 위에서 본 앞뒤의 둥근 선, 옆에서 본 코와 꼬리의 기울기
            let rake = a > 0 ? 0.15 * pow(t - 0.56, 2) : 0.24 * pow(t - 0.68, 2)
            x -= sign * (0.17 * c * c * pow(end, 6) + rake * pow(end, 8))
            var y = bottom(x) + t * (top(x) - bottom(x))
            // 보닛의 두 줄기
            if a > 0 {
                y += 0.007 * bump(abs(c) - 0.5 + 0.1 * end, 0.055) * smooth(b, 0.9, 1) * smooth(x, hood - 0.44, hood + 0.16)
            }
            // 옆면의 선 하나. 위는 안으로 눕고 아래는 오목
            let lineY = car.crease[0] - car.crease[1] * pow(x - 0.9, 2)
            let from = y - lineY
            let soft = sqrt(from * from + 0.00012)
            var half = car.width / 2 - 0.3 * ((soft + from) / 2) - 0.036 * (1 - exp(-(soft - from) / 2 / 0.07))
            half += 0.024 * bump(y - sill - 0.2, 0.1) - 0.07 * smooth(sill + 0.13 - y, 0, 0.16)
            half -= 0.12 * pow(end, 5) * (car.width / 2) + 0.05 * smooth(end, 0.86, 1)
            // 바퀴 둘레의 볼록한 테, 뒷바퀴 위 어깨
            for wheel in car.wheels {
                let distance = hypot(x - wheel, y - car.wheelRadius)
                half += 0.03 * bump(distance - car.archRadius - 0.01, 0.085) * smooth(lineY - y, -0.02, 0.12)
            }
            half += 0.022 * bump(x - car.wheels[1], 0.55) * smooth(y, lineY - 0.12, lineY)
            return [x, y, c * half]
        }
    }

    /// 유리와 지붕
    private static func cabin(_ k: CarShape.Cabin) -> Part {
        shell(cells: 52, sharpness: 10) { q in
            let (a, b, c) = (q.x, q.y, q.z)
            let t = (b + 1) / 2
            let sign: Double = a > 0 ? 1 : a < 0 ? -1 : 0
            let front = k.frontBase + (k.frontTop - k.frontBase) * t
            let rear = k.rearBase + (k.rearTop - k.rearBase) * t
            let x = (front + rear) / 2 + a * (front - rear) / 2 - sign * 0.13 * c * c * pow(abs(a), 5)
            let roof = k.height - k.curve * pow(x - k.peak, 2) - 0.018 * c * c
            let half = k.baseHalfWidth + (k.topHalfWidth - k.baseHalfWidth) * (0.72 * t + 0.28 * t * t)
            return [x, k.y0 + t * (roof - k.y0), c * half * (1 - (a < 0 ? 0.13 : 0.07) * pow(a, 4))]
        }
    }

    /// 바퀴 하나. 타이어, 테, 살 열 쌍, 브레이크 판
    private mutating func addWheel(_ car: CarShape, x: Double, side: Double) {
        let r = car.wheelRadius
        let out = car.width / 2 - 0.025
        let rim = r * 0.8
        add(.tire, Self.lathe([(rim - 0.01, out - 0.03), (rim + 0.005, out - 0.008), (r - 0.05, out), (r - 0.015, out - 0.012), (r, out - 0.045), (r, out - 0.19), (r - 0.03, out - 0.225), (0.1, out - 0.225)], x: x, y: r, side: side))
        add(.metal, Self.lathe([(rim - 0.035, out - 0.055), (rim - 0.022, out - 0.012), (rim - 0.008, out - 0.008), (rim + 0.003, out - 0.02)], x: x, y: r, side: side))
        add(.plastic, Self.lathe([(0, out - 0.12), (rim * 0.9, out - 0.12), (rim - 0.02, out - 0.05)], x: x, y: r, side: side))
        add(.brake, Self.lathe([(0, out - 0.095), (rim * 0.66, out - 0.095), (rim * 0.66, out - 0.11)], x: x, y: r, side: side))
        add(.metal, Self.lathe([(0, out - 0.02), (0.055, out - 0.022), (0.078, out - 0.034), (0.082, out - 0.06)], x: x, y: r, side: side))

        let half = (rim - 0.075) / 2
        let middle = 0.07 + half
        for i in 0..<10 {
            for offset in [-0.085, 0.085] {
                let angle = Double(i) * .pi / 5 + .pi / 2 + offset
                add(.metal, Self.block(
                    [x + cos(angle) * middle, r + sin(angle) * middle, side * (out - 0.045)], [half, 0.0085, 0.012],
                    turn: angle + offset * 0.25, sharpness: 4, cells: 3
                ) { p, q in
                    [p.x, p.y * (1.25 - 0.25 * q.x), p.z + side * 0.022 * q.x * q.x * (q.x > 0 ? 1 : 0.2)]
                })
            }
        }
    }

    private mutating func addMirrors(_ car: CarShape) {
        let x = car.cabin.frontBase - 0.44
        let y = Profile(car.top)(x)
        let z = car.width / 2 - 0.005
        for side in [1.0, -1.0] {
            add(.paint, Self.block([x, y + 0.078, side * z], [0.072, 0.05, 0.112], sharpness: 3.4, cells: 10) { p, q in
                [p.x - q.z * side * 0.045 - 0.02 * q.y, p.y * (1 + 0.1 * q.z * side), p.z]
            })
            add(.plastic, Self.block([x, y + 0.012, side * (z - 0.11)], [0.05, 0.03, 0.125], sharpness: 4) { p, q in
                [p.x, p.y + q.z * side * 0.022, p.z]
            })
        }
    }

    /// 트럭 짐칸을 두르는 판 넷. 앞판만 조금 높음
    private mutating func addBedWalls(_ car: CarShape) {
        guard let bed = car.bed, let height = car.bedWall else { return }
        let (rear, front) = (bed[0], bed[1])
        let floor = 0.76
        let half = height / 2
        let middle = (rear + front) / 2
        let z = car.width / 2 - 0.035
        let walls: [(Vec, Vec)] = [
            ([middle, floor + half, z], [(front - rear) / 2 + 0.1, half, 0.03]),
            ([middle, floor + half, -z], [(front - rear) / 2 + 0.1, half, 0.03]),
            ([rear - 0.07, floor + half, 0], [0.03, half, z]),
            ([front + 0.06, floor + half + 0.12, 0], [0.03, half + 0.12, z]),
        ]
        for (center, size) in walls {
            add(.paint, Self.block(center, size, sharpness: 14, cells: 8))
        }
    }
}
