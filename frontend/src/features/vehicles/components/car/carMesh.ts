import type { CarShape, Profile } from '@/features/vehicles/components/car/carShapes'

/** 재질 번호. carShader 의 uMaterial 과 같은 값 */
export const MATERIAL = { BODY: 0, CABIN: 1, TIRE: 2, METAL: 3, PLASTIC: 4, PAINT: 5, SHADOW: 6, VOID: 7, BRAKE: 8 } as const

export interface Mesh {
  positions: number[]
  normals: number[]
  /** 모서리를 둥글린 상자 위의 자리(-1~1). 유리·문 틈을 그 자리로 그림 */
  params: number[]
  indices: number[]
}

type Vec3 = [number, number, number]
type Point = readonly [number, number]

/** 단조 에르미트 보간. 점 사이에서 출렁이지 않음 */
export function profile(points: Profile): (x: number) => number {
  const last = points.length - 1
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]))
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0]
    if (i === last) return slopes[last - 1]
    const product = slopes[i - 1] * slopes[i]
    return product <= 0 ? 0 : (2 * product) / (slopes[i - 1] + slopes[i])
  })
  return (value) => {
    const x = Math.min(Math.max(value, points[0][0]), points[last][0])
    let i = 0
    while (i < last - 1 && x > points[i + 1][0]) i++
    const h = points[i + 1][0] - points[i][0]
    const t = (x - points[i][0]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * points[i][1] +
      (t3 - 2 * t2 + t) * h * tangents[i] +
      (3 * t2 - 2 * t3) * points[i + 1][1] +
      (t3 - t2) * h * tangents[i + 1]
    )
  }
}

const smooth = (x: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
const bump = (x: number, width: number) => Math.exp(-((x / width) ** 2))

/** 법선은 이웃 면의 평균. 매끈한 곡면으로 보이게 */
function withNormals(positions: number[], params: number[], indices: number[]): Mesh {
  const normals = new Array<number>(positions.length).fill(0)
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3
    const b = indices[i + 1] * 3
    const c = indices[i + 2] * 3
    const ux = positions[b] - positions[a]
    const uy = positions[b + 1] - positions[a + 1]
    const uz = positions[b + 2] - positions[a + 2]
    const vx = positions[c] - positions[a]
    const vy = positions[c + 1] - positions[a + 1]
    const vz = positions[c + 2] - positions[a + 2]
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    for (const vertex of [a, b, c]) for (let k = 0; k < 3; k++) normals[vertex + k] += normal[k]
  }
  return { positions, normals, params, indices }
}

/** 모서리를 둥글린 상자를 map 으로 구부린 껍데기. sharpness 가 클수록 각짐 */
function shell(cells: number, sharpness: number, map: (a: number, b: number, c: number) => Vec3): Mesh {
  const positions: number[] = []
  const params: number[] = []
  const indices: number[] = []
  const seen = new Map<string, number>()

  function vertex(q: Vec3) {
    const size = q.reduce((sum, v) => sum + Math.abs(v) ** sharpness, 0) ** (1 / sharpness)
    const [a, b, c] = q.map((v) => v / size)
    // 여섯 면이 만나는 모서리의 점은 하나로. 법선이 갈라져 금이 보이지 않게
    const key = [a, b, c].map((v) => Math.round(v * 1e5)).join()
    const known = seen.get(key)
    if (known !== undefined) return known
    const index = positions.length / 3
    positions.push(...map(a, b, c))
    params.push(a, b, c)
    seen.set(key, index)
    return index
  }

  // 굽는 모서리 쪽을 촘촘하게
  const spread = (v: number) => 0.35 * v + 0.65 * Math.sin((v * Math.PI) / 2)
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [-1, 1]) {
      const grid: number[] = []
      for (let i = 0; i <= cells; i++) {
        for (let j = 0; j <= cells; j++) {
          const q: Vec3 = [0, 0, 0]
          q[axis] = side
          q[(axis + 1) % 3] = spread((2 * i) / cells - 1)
          q[(axis + 2) % 3] = spread((2 * j) / cells - 1)
          grid.push(vertex(q))
        }
      }
      for (let i = 0; i < cells; i++) {
        for (let j = 0; j < cells; j++) {
          const a = grid[i * (cells + 1) + j]
          const b = grid[(i + 1) * (cells + 1) + j]
          const c = grid[(i + 1) * (cells + 1) + j + 1]
          const d = grid[i * (cells + 1) + j + 1]
          if (side > 0) indices.push(a, b, c, a, c, d)
          else indices.push(a, c, b, a, d, c)
        }
      }
    }
  }
  return withNormals(positions, params, indices)
}

/** 작은 부품. 가운데·반 크기, 필요하면 돌리고(turn) 구부림(bend) */
function block(
  [x, y, z]: Vec3,
  [hx, hy, hz]: Vec3,
  { turn = 0, sharpness = 6, cells = 6, bend = (p: Vec3) => p }: { turn?: number; sharpness?: number; cells?: number; bend?: (p: Vec3, a: number, b: number, c: number) => Vec3 } = {},
): Mesh {
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  return shell(cells, sharpness, (a, b, c) => {
    const [px, py, pz] = bend([a * hx, b * hy, c * hz], a, b, c)
    return [x + px * cos - py * sin, y + px * sin + py * cos, z + pz]
  })
}

/** [반지름, 바깥쪽 자리] 단면을 바퀴 축으로 한 바퀴 돌린 것 */
function lathe(section: readonly Point[], x: number, y: number, side: number): Mesh {
  const STEPS = 60
  const rows = section.length
  const positions: number[] = []
  const params: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= STEPS; i++) {
    const angle = (i / STEPS) * Math.PI * 2
    for (const [radius, z] of section) {
      positions.push(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z * side)
      params.push(radius, 0, 0)
    }
  }
  for (let i = 0; i < STEPS; i++) {
    for (let j = 0; j < rows - 1; j++) {
      const a = i * rows + j
      const b = a + rows
      if (side > 0) indices.push(a, b, b + 1, a, b + 1, a + 1)
      else indices.push(a, b + 1, b, a, a + 1, b + 1)
    }
  }
  return withNormals(positions, params, indices)
}

/** 창 아래의 차체. 바퀴 자리·문 틈·램프는 carShader 가 그림 */
function lowerBody(car: CarShape): Mesh {
  const top = profile(car.top)
  const bottom = profile(car.bottom)
  const sill = bottom(0)
  return shell(80, 9, (a, b, c) => {
    const t = (b + 1) / 2
    const end = Math.abs(a)
    let x = (a * car.length) / 2
    // 위에서 본 앞뒤의 둥근 선, 옆에서 본 코와 꼬리의 기울기
    const rake = a > 0 ? 0.15 * (t - 0.56) ** 2 : 0.24 * (t - 0.68) ** 2
    x -= Math.sign(a) * (0.17 * c * c * end ** 6 + rake * end ** 8)
    let y = bottom(x) + t * (top(x) - bottom(x))
    // 보닛의 두 줄기
    if (a > 0) {
      const hood = car.cabin.frontBase
      y += 0.007 * bump(Math.abs(c) - 0.5 + 0.1 * end, 0.055) * smooth(b, 0.9, 1) * smooth(x, hood - 0.44, hood + 0.16)
    }
    // 옆면의 선 하나. 위는 안으로 눕고 아래는 오목
    const lineY = car.crease[0] - car.crease[1] * (x - 0.9) ** 2
    const from = y - lineY
    const soft = Math.sqrt(from * from + 0.00012)
    let half = car.width / 2 - 0.3 * ((soft + from) / 2) - 0.036 * (1 - Math.exp(-(soft - from) / 2 / 0.07))
    half += 0.024 * bump(y - sill - 0.2, 0.1) - 0.07 * smooth(sill + 0.13 - y, 0, 0.16)
    half -= 0.12 * end ** 5 * (car.width / 2) + 0.05 * smooth(end, 0.86, 1)
    // 바퀴 둘레의 볼록한 테, 뒷바퀴 위 어깨
    for (const wheel of car.wheels) {
      const distance = Math.hypot(x - wheel, y - car.wheelRadius)
      half += 0.03 * bump(distance - car.archRadius - 0.01, 0.085) * smooth(lineY - y, -0.02, 0.12)
    }
    half += 0.022 * bump(x - car.wheels[1], 0.55) * smooth(y, lineY - 0.12, lineY)
    return [x, y, c * half]
  })
}

/** 유리와 지붕 */
function cabin({ cabin: k }: CarShape): Mesh {
  return shell(52, 10, (a, b, c) => {
    const t = (b + 1) / 2
    const front = k.frontBase + (k.frontTop - k.frontBase) * t
    const rear = k.rearBase + (k.rearTop - k.rearBase) * t
    const x = (front + rear) / 2 + (a * (front - rear)) / 2 - Math.sign(a) * 0.13 * c * c * Math.abs(a) ** 5
    const roof = k.height - k.curve * (x - k.peak) ** 2 - 0.018 * c * c
    const half = k.baseHalfWidth + (k.topHalfWidth - k.baseHalfWidth) * (0.72 * t + 0.28 * t * t)
    return [x, k.y0 + t * (roof - k.y0), c * half * (1 - (a < 0 ? 0.13 : 0.07) * a ** 4)]
  })
}

/** 바퀴 하나. 타이어, 테, 살 열 쌍, 브레이크 판 */
function wheel(car: CarShape, x: number, side: number): [number, Mesh][] {
  const r = car.wheelRadius
  const out = car.width / 2 - 0.025
  const rim = r * 0.8
  const parts: [number, Mesh][] = [
    [MATERIAL.TIRE, lathe([[rim - 0.01, out - 0.03], [rim + 0.005, out - 0.008], [r - 0.05, out], [r - 0.015, out - 0.012], [r, out - 0.045], [r, out - 0.19], [r - 0.03, out - 0.225], [0.1, out - 0.225]], x, r, side)],
    [MATERIAL.METAL, lathe([[rim - 0.035, out - 0.055], [rim - 0.022, out - 0.012], [rim - 0.008, out - 0.008], [rim + 0.003, out - 0.02]], x, r, side)],
    [MATERIAL.PLASTIC, lathe([[0, out - 0.12], [rim * 0.9, out - 0.12], [rim - 0.02, out - 0.05]], x, r, side)],
    [MATERIAL.BRAKE, lathe([[0, out - 0.095], [rim * 0.66, out - 0.095], [rim * 0.66, out - 0.11]], x, r, side)],
    [MATERIAL.METAL, lathe([[0, out - 0.02], [0.055, out - 0.022], [0.078, out - 0.034], [0.082, out - 0.06]], x, r, side)],
  ]
  const half = (rim - 0.075) / 2
  for (let i = 0; i < 10; i++) {
    for (const offset of [-0.085, 0.085]) {
      const angle = (i * Math.PI) / 5 + Math.PI / 2 + offset
      const middle = 0.07 + half
      parts.push([
        MATERIAL.METAL,
        block([x + Math.cos(angle) * middle, r + Math.sin(angle) * middle, side * (out - 0.045)], [half, 0.0085, 0.012], {
          turn: angle + offset * 0.25,
          sharpness: 4,
          cells: 3,
          bend: ([px, py, pz], a) => [px, py * (1.25 - 0.25 * a), pz + side * 0.022 * a * a * (a > 0 ? 1 : 0.2)],
        }),
      ])
    }
  }
  return parts
}

function mirrors(car: CarShape): [number, Mesh][] {
  const x = car.cabin.frontBase - 0.44
  const y = profile(car.top)(x)
  const z = car.width / 2 - 0.005
  return [1, -1].flatMap((side): [number, Mesh][] => [
    [MATERIAL.PAINT, block([x, y + 0.078, side * z], [0.072, 0.05, 0.112], { sharpness: 3.4, cells: 10, bend: ([px, py, pz], _a, b, c) => [px - c * side * 0.045 - 0.02 * b, py * (1 + 0.1 * c * side), pz] })],
    [MATERIAL.PLASTIC, block([x, y + 0.012, side * (z - 0.11)], [0.05, 0.03, 0.125], { sharpness: 4, bend: ([px, py, pz], _a, _b, c) => [px, py + c * side * 0.022, pz] })],
  ])
}

/** 트럭 짐칸을 두르는 판 넷. 앞판만 조금 높음 */
function bedWalls(car: CarShape): [number, Mesh][] {
  if (car.bed === undefined || car.bedWall === undefined) return []
  const [rear, front] = car.bed
  const floor = 0.76
  const half = car.bedWall / 2
  const middle = (rear + front) / 2
  const wall = (center: Vec3, size: Vec3): [number, Mesh] => [MATERIAL.PAINT, block(center, size, { sharpness: 14, cells: 8 })]
  const z = car.width / 2 - 0.035
  return [
    wall([middle, floor + half, z], [(front - rear) / 2 + 0.1, half, 0.03]),
    wall([middle, floor + half, -z], [(front - rear) / 2 + 0.1, half, 0.03]),
    wall([rear - 0.07, floor + half, 0], [0.03, half, z]),
    wall([front + 0.06, floor + half + 0.12, 0], [0.03, half + 0.12, z]),
  ]
}

/** 차 한 대. 재질마다 그물 하나로 합침(그리는 횟수를 줄임) */
export function buildCar(car: CarShape): Map<number, Mesh> {
  const x = car.length / 2 + 0.95
  const parts: [number, Mesh][] = [
    [MATERIAL.SHADOW, { positions: [-x, 0, -2, x, 0, -2, x, 0, 2, -x, 0, 2], normals: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], params: new Array<number>(12).fill(0), indices: [0, 1, 2, 0, 2, 3] }],
    [MATERIAL.BODY, lowerBody(car)],
    [MATERIAL.CABIN, cabin(car)],
    ...car.wheels.flatMap((wheelX) => [1, -1].flatMap((side) => wheel(car, wheelX, side))),
    ...mirrors(car),
    ...bedWalls(car),
    // 바퀴 자리로 반대편이 비쳐 보이지 않게 막는 속
    [MATERIAL.VOID, block([0, 0.52, 0], [car.length / 2 - 0.42, 0.24, car.width / 2 - 0.36], { sharpness: 8, cells: 4 })],
  ]

  const merged = new Map<number, Mesh>()
  for (const [material, part] of parts) {
    const into = merged.get(material) ?? { positions: [], normals: [], params: [], indices: [] }
    merged.set(material, into)
    const base = into.positions.length / 3
    // push(...큰 배열) 은 인자 수 한도에 걸림
    for (const v of part.positions) into.positions.push(v)
    for (const v of part.normals) into.normals.push(v)
    for (const v of part.params) into.params.push(v)
    for (const v of part.indices) into.indices.push(v + base)
  }
  return merged
}
