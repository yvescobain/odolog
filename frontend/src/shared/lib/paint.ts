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

/** 색상판에서 직접 고른 색(#RRGGBB, 대문자) */
export type CustomColor = `#${string}`

/** 차 색 하나. 이름 색이거나 직접 고른 색. 서버에는 칸이 둘(color·customColor)이고 하나만 참 */
export type Paint = PaintColor | CustomColor

export function isCustomColor(value: string | null | undefined): value is CustomColor {
  return /^#[0-9A-F]{6}$/i.test(value ?? '')
}

/** 응답의 두 칸을 하나로. 둘 다 없거나 모르는 값이면 null */
export function paintOf(vehicle: { color: string | null; customColor?: string | null }): Paint | null {
  if (isCustomColor(vehicle.customColor)) return vehicle.customColor
  return isPaintColor(vehicle.color) ? vehicle.color : null
}

/** 견본 색. 실제 차 색이라 불투명·테마 무관(--swatch-*) */
export function swatchVar(color: PaintColor): string {
  return `var(--swatch-${color.toLowerCase()})`
}

export function paintCss(paint: Paint): string {
  return isCustomColor(paint) ? paint : swatchVar(paint)
}

/** CSS 변수를 못 받는 자리(차 그림·색상판)의 #RRGGBB. 이름 색은 index.css 에서 읽음. 두 벌로 두지 않으려고 */
export function paintHex(paint: Paint): string {
  if (isCustomColor(paint)) return paint
  return getComputedStyle(document.documentElement).getPropertyValue(swatchVar(paint).slice(4, -1)).trim() || '#b9bec5'
}

/** 다크 바닥에서 색 없음의 빈 고리로 보일 만큼 어두운 색 */
export function isNearBlack(paint: Paint): boolean {
  if (!isCustomColor(paint)) return paint === 'BLACK'
  const value = Number.parseInt(paint.slice(1), 16)
  return Math.max(value >> 16, (value >> 8) & 255, value & 255) < 64
}
