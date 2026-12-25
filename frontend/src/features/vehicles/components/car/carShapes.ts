import type { BodyType } from '@/features/vehicles/api/types'

/** [앞뒤 자리, 높이] 목록. 사이는 매끈하게 이음 */
export type Profile = readonly (readonly [number, number])[]

/**
 * 차 한 종류의 치수(m). x 는 앞이 +, y 는 바닥이 0, z 는 좌우
 * 특정 회사의 차를 본뜨지 않음. 앞뒤 얼굴은 모든 종류가 같음(carShader)
 */
export interface CarShape {
  length: number
  width: number
  /** 앞바퀴·뒷바퀴의 x */
  wheels: readonly [number, number]
  wheelRadius: number
  /** 바퀴 자리를 파낸 원의 반지름 */
  archRadius: number
  /** 차체 윗선(보닛 → 창 아래 → 트렁크)과 아랫선 */
  top: Profile
  bottom: Profile
  /** 유리와 지붕. 아래 끝 y0 에서 지붕 height 까지, 앞뒤 끝이 아래(Base)와 위(Top)에서 다름 */
  cabin: {
    y0: number
    height: number
    peak: number
    curve: number
    frontBase: number
    frontTop: number
    rearBase: number
    rearTop: number
    baseHalfWidth: number
    topHalfWidth: number
  }
  /** 옆 유리의 앞뒤·위아래 끝(-1~1, 0~1)과 기둥 자리 */
  sideGlass: { rear: number; front: number; bottom: number; top: number; pillars: readonly number[] }
  /** 뒷유리의 아래 끝(0~1) */
  rearGlassBottom: number
  /** 문 틈. 앞문 앞, 앞문 뒤, 뒷문 뒤(두 짝이면 없음). cut 은 뒷바퀴를 피해 아래가 앞으로 휘는 정도 */
  doors: { front: number; middle: number; rear?: number; cut: number; handleY: number }
  /** 옆면을 지나는 선의 높이와 휘는 정도 */
  crease: readonly [number, number]
  frontLampY: number
  rearLampY: number
  /** 앞뒤 범퍼 아래 끝 */
  bumperY: number
  /** 검은 유리 지붕의 앞뒤 끝. 없으면 차체 색 */
  glassRoof?: readonly [number, number]
  /** 짐칸 덮개·바닥의 뒤, 앞, 폭의 반. 차체 윗면의 어두운 자리 */
  bed?: readonly [number, number, number]
  /** 짐칸을 두르는 판의 높이. 트럭만 */
  bedWall?: number
}

export const CAR_SHAPES: Record<BodyType, CarShape> = {
  COMPACT: {
    length: 3.62, width: 1.6, wheels: [1.2, -1.2], wheelRadius: 0.295, archRadius: 0.33,
    top: [[-1.81, 0.99], [-1.6, 1.01], [-0.6, 0.98], [0.4, 0.96], [0.95, 0.945], [1.35, 0.895], [1.65, 0.82], [1.81, 0.75]],
    bottom: [[-1.81, 0.33], [-1.55, 0.23], [-0.9, 0.18], [0.9, 0.18], [1.55, 0.18], [1.81, 0.21]],
    cabin: { y0: 0.83, height: 1.5, peak: -0.15, curve: 0.055, frontBase: 1.16, frontTop: 0.3, rearBase: -1.77, rearTop: -1.36, baseHalfWidth: 0.715, topHalfWidth: 0.545 },
    sideGlass: { rear: -0.84, front: 0.9, bottom: 0.26, top: 0.885, pillars: [0.2, -0.5] },
    rearGlassBottom: 0.34,
    doors: { front: 0.86, middle: -0.02, rear: -0.82, cut: 0.32, handleY: 0.825 },
    crease: [0.875, 0.012], frontLampY: 0.69, rearLampY: 0.87, bumperY: 0.27,
  },
  HATCHBACK: {
    length: 4.28, width: 1.82, wheels: [1.36, -1.29], wheelRadius: 0.345, archRadius: 0.38,
    top: [[-2.14, 1.01], [-1.95, 1.04], [-0.7, 0.995], [0.4, 0.97], [1.0, 0.955], [1.5, 0.915], [1.9, 0.855], [2.14, 0.785]],
    bottom: [[-2.14, 0.35], [-1.85, 0.24], [-1.1, 0.185], [1.1, 0.185], [1.85, 0.175], [2.14, 0.2]],
    cabin: { y0: 0.84, height: 1.47, peak: -0.05, curve: 0.058, frontBase: 1.24, frontTop: 0.22, rearBase: -2.08, rearTop: -1.5, baseHalfWidth: 0.8, topHalfWidth: 0.58 },
    sideGlass: { rear: -0.8, front: 0.9, bottom: 0.27, top: 0.89, pillars: [0.15] },
    rearGlassBottom: 0.34,
    doors: { front: 1.0, middle: 0.03, rear: -0.88, cut: 0.42, handleY: 0.825 },
    crease: [0.875, 0.013], frontLampY: 0.715, rearLampY: 0.885, bumperY: 0.285,
    glassRoof: [0.5, -0.7],
  },
  SEDAN: {
    length: 4.98, width: 1.925, wheels: [1.6, -1.41], wheelRadius: 0.368, archRadius: 0.402,
    top: [[-2.49, 1.035], [-2.3, 1.06], [-1.8, 1.045], [-0.9, 1.0], [0.2, 0.975], [1.0, 0.965], [1.6, 0.925], [2.15, 0.868], [2.49, 0.8]],
    bottom: [[-2.49, 0.36], [-2.15, 0.24], [-1.2, 0.185], [1.2, 0.185], [2.15, 0.17], [2.49, 0.2]],
    cabin: { y0: 0.84, height: 1.465, peak: 0, curve: 0.07, frontBase: 1.34, frontTop: 0.2, rearBase: -2.18, rearTop: -0.98, baseHalfWidth: 0.835, topHalfWidth: 0.575 },
    sideGlass: { rear: -0.79, front: 0.905, bottom: 0.27, top: 0.9, pillars: [0.12] },
    rearGlassBottom: 0.35,
    doors: { front: 1.08, middle: 0.05, rear: -0.95, cut: 0.47, handleY: 0.815 },
    crease: [0.865, 0.014], frontLampY: 0.715, rearLampY: 0.9, bumperY: 0.285,
    glassRoof: [0.52, -0.62],
  },
  COUPE: {
    length: 4.62, width: 1.9, wheels: [1.5, -1.27], wheelRadius: 0.37, archRadius: 0.402,
    top: [[-2.31, 0.985], [-2.1, 1.01], [-1.6, 0.99], [-0.7, 0.935], [0.2, 0.905], [1.0, 0.895], [1.6, 0.865], [2.05, 0.81], [2.31, 0.745]],
    bottom: [[-2.31, 0.33], [-2.0, 0.21], [-1.1, 0.155], [1.1, 0.155], [2.0, 0.15], [2.31, 0.18]],
    cabin: { y0: 0.77, height: 1.335, peak: -0.05, curve: 0.08, frontBase: 1.16, frontTop: 0.04, rearBase: -2.02, rearTop: -0.82, baseHalfWidth: 0.81, topHalfWidth: 0.54 },
    sideGlass: { rear: -0.74, front: 0.9, bottom: 0.28, top: 0.9, pillars: [-0.12] },
    rearGlassBottom: 0.36,
    doors: { front: 0.98, middle: -0.44, cut: 0, handleY: 0.76 },
    crease: [0.81, 0.013], frontLampY: 0.66, rearLampY: 0.85, bumperY: 0.265,
    glassRoof: [0.36, -0.56],
  },
  SUV: {
    length: 4.8, width: 1.975, wheels: [1.52, -1.38], wheelRadius: 0.415, archRadius: 0.452,
    top: [[-2.4, 1.2], [-2.2, 1.225], [-1.6, 1.21], [-0.6, 1.175], [0.4, 1.16], [1.05, 1.15], [1.6, 1.125], [2.1, 1.075], [2.4, 1.0]],
    bottom: [[-2.4, 0.43], [-2.1, 0.32], [-1.2, 0.265], [1.2, 0.265], [2.1, 0.26], [2.4, 0.3]],
    cabin: { y0: 1.0, height: 1.775, peak: 0.05, curve: 0.036, frontBase: 1.34, frontTop: 0.44, rearBase: -2.38, rearTop: -1.86, baseHalfWidth: 0.885, topHalfWidth: 0.68 },
    sideGlass: { rear: -0.88, front: 0.905, bottom: 0.27, top: 0.885, pillars: [0.27, -0.5] },
    rearGlassBottom: 0.33,
    doors: { front: 1.06, middle: 0.06, rear: -0.9, cut: 0.47, handleY: 0.965 },
    crease: [1.02, 0.01], frontLampY: 0.905, rearLampY: 1.06, bumperY: 0.395,
    glassRoof: [0.52, -0.8],
  },
  VAN: {
    length: 5.1, width: 1.99, wheels: [1.62, -1.45], wheelRadius: 0.375, archRadius: 0.412,
    top: [[-2.55, 1.12], [-2.3, 1.145], [-0.6, 1.11], [0.6, 1.09], [1.3, 1.07], [1.8, 1.02], [2.25, 0.94], [2.55, 0.85]],
    bottom: [[-2.55, 0.37], [-2.2, 0.25], [-1.2, 0.2], [1.2, 0.2], [2.2, 0.19], [2.55, 0.22]],
    cabin: { y0: 0.95, height: 1.86, peak: -0.4, curve: 0.026, frontBase: 1.86, frontTop: 0.86, rearBase: -2.52, rearTop: -2.28, baseHalfWidth: 0.9, topHalfWidth: 0.72 },
    sideGlass: { rear: -0.91, front: 0.91, bottom: 0.23, top: 0.86, pillars: [0.32, -0.36] },
    rearGlassBottom: 0.3,
    doors: { front: 1.3, middle: 0.26, rear: -0.96, cut: 0.1, handleY: 0.93 },
    crease: [0.99, 0.01], frontLampY: 0.77, rearLampY: 1.0, bumperY: 0.3,
    glassRoof: [0.8, -0.3],
  },
  PICKUP: {
    length: 5.35, width: 1.97, wheels: [1.7, -1.52], wheelRadius: 0.41, archRadius: 0.452,
    top: [[-2.67, 1.19], [-2.45, 1.2], [-0.9, 1.19], [0.4, 1.17], [1.1, 1.16], [1.8, 1.14], [2.35, 1.09], [2.67, 1.01]],
    bottom: [[-2.67, 0.5], [-2.35, 0.39], [-1.3, 0.32], [1.3, 0.32], [2.35, 0.31], [2.67, 0.35]],
    cabin: { y0: 1.0, height: 1.82, peak: 0.25, curve: 0.05, frontBase: 1.44, frontTop: 0.6, rearBase: -0.98, rearTop: -0.76, baseHalfWidth: 0.885, topHalfWidth: 0.69 },
    sideGlass: { rear: -0.86, front: 0.89, bottom: 0.25, top: 0.88, pillars: [0.1] },
    rearGlassBottom: 0.3,
    doors: { front: 1.18, middle: 0.2, rear: -0.72, cut: 0.04, handleY: 0.985 },
    crease: [1.03, 0.006], frontLampY: 0.92, rearLampY: 1.04, bumperY: 0.44,
    bed: [-2.42, -1.02, 0.76],
  },
  TRUCK: {
    length: 5.1, width: 1.76, wheels: [1.42, -1.3], wheelRadius: 0.33, archRadius: 0.37,
    top: [[-2.55, 0.8], [0.4, 0.8], [0.8, 1.16], [2.1, 1.16], [2.55, 1.08]],
    bottom: [[-2.55, 0.46], [-2.2, 0.42], [0.2, 0.42], [0.9, 0.32], [2.2, 0.28], [2.55, 0.32]],
    cabin: { y0: 0.95, height: 1.96, peak: 1.4, curve: 0.05, frontBase: 2.5, frontTop: 1.98, rearBase: 0.7, rearTop: 0.8, baseHalfWidth: 0.8, topHalfWidth: 0.68 },
    sideGlass: { rear: -0.72, front: 0.86, bottom: 0.26, top: 0.87, pillars: [] },
    rearGlassBottom: 0.36,
    doors: { front: 2.12, middle: 0.98, cut: 0, handleY: 0.98 },
    crease: [1.03, 0], frontLampY: 0.84, rearLampY: 0.72, bumperY: 0.39,
    bed: [-2.42, 0.56, 0.74], bedWall: 0.4,
  },
}
