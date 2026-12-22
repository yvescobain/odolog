/** 차체 색 이름(서버 VehicleColor). 순서가 고르는 칸의 순서 */
export const PAINT_COLORS = [
  'WHITE',
  'SILVER',
  'GRAY',
  'BLACK',
  'RED',
  'BLUE',
  'GREEN',
  'YELLOW',
  'ORANGE',
  'BROWN',
] as const

export type PaintColor = (typeof PAINT_COLORS)[number]

/** 모르는 값(새 서버의 새 색)·null 은 견본 없음 */
export function isPaintColor(value: string | null | undefined): value is PaintColor {
  return PAINT_COLORS.includes(value as PaintColor)
}

/** 견본 색. 실제 차 색이라 불투명·테마 무관(--swatch-*) */
export function swatchVar(color: PaintColor): string {
  return `var(--swatch-${color.toLowerCase()})`
}

/** 도장 마감. 펄은 옅은 무지갯빛, 메탈릭은 결이 있는 광, 유광은 또렷한 반사 */
export type PaintFinish = 'pearl' | 'metallic' | 'gloss'

export const PAINT_FINISH: Record<PaintColor, PaintFinish> = {
  WHITE: 'pearl',
  SILVER: 'metallic',
  GRAY: 'metallic',
  BLACK: 'gloss',
  RED: 'gloss',
  BLUE: 'metallic',
  GREEN: 'metallic',
  YELLOW: 'gloss',
  ORANGE: 'gloss',
  BROWN: 'metallic',
}
