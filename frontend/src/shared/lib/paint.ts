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

/** 모르는 값(새 서버의 새 색)·null 은 빛 없음 */
export function isPaintColor(value: string | null | undefined): value is PaintColor {
  return PAINT_COLORS.includes(value as PaintColor)
}

/** 한 도장의 세 톤. 빛을 정면으로 받는 면(glint)·본색(core)·돌아선 면(deep). 색조가 조금씩 다름 */
export type PaintTone = 'deep' | 'core' | 'glint'

/** 빛 색. 값은 index.css 의 --paint-* (테마마다 다름) */
export function paintVar(color: PaintColor, tone: PaintTone = 'core'): string {
  return tone === 'core' ? `var(--paint-${color.toLowerCase()})` : `var(--paint-${color.toLowerCase()}-${tone})`
}

/** 빛 세기(0~1). 글자 대비가 허락하는 최대치가 색마다 다름 */
export function paintLevelVar(color: PaintColor): string {
  return `var(--paint-${color.toLowerCase()}-level)`
}

/** 그리는 상자 폭의 % 와 상한(rem) 중 작은 쪽. 넓은 화면에서 빛이 본문을 벗어나지 않게 */
export type Span = { cqw: number; rem: number }

export type Light = { tone: PaintTone; x: Span; y: number; rx: Span; ry: Span; alpha: number }

/**
 * 차 한 대를 비추는 빛 세 겹. x 는 화면 가운데에서의 거리, y 는 rem
 * 좁은 화면은 머리말 글자가 위로 올라와 빛의 높이도 폭을 따라 줄어듦
 * 오른쪽 위에서 비스듬히. 머리말 글자는 왼쪽이라 진한 곳과 겹치지 않음
 * iOS Tokens.swift 의 PaintGlow 와 같은 배치
 */
export const LIGHTS: Light[] = [
  { tone: 'deep', x: { cqw: -12, rem: -12 }, y: -12, rx: { cqw: 90, rem: 62 }, ry: { cqw: 110, rem: 38 }, alpha: 0.42 },
  { tone: 'core', x: { cqw: 22, rem: 16 }, y: -8, rx: { cqw: 85, rem: 46 }, ry: { cqw: 95, rem: 33 }, alpha: 0.9 },
  { tone: 'glint', x: { cqw: 40, rem: 34 }, y: -5, rx: { cqw: 62, rem: 30 }, ry: { cqw: 56, rem: 19 }, alpha: 0.9 },
]

/** 여러 대일 때 차마다 옮기는 거리와 배율. 첫 차가 주광, 나머지는 작고 옅게 뒤에서 */
export const PLACEMENTS: Record<number, { x: Span; scale: number; strength: number }[]> = {
  1: [{ x: { cqw: 0, rem: 0 }, scale: 1, strength: 1 }],
  2: [
    { x: { cqw: 6, rem: 5 }, scale: 0.9, strength: 0.85 },
    { x: { cqw: -44, rem: -36 }, scale: 0.8, strength: 0.6 },
  ],
  3: [
    { x: { cqw: 8, rem: 8 }, scale: 0.85, strength: 0.8 },
    { x: { cqw: -28, rem: -22 }, scale: 0.7, strength: 0.6 },
    { x: { cqw: -62, rem: -50 }, scale: 0.7, strength: 0.6 },
  ],
}

/** 중심에서 가장자리까지의 세기. 양 끝이 평평한 곡선이라 테두리가 보이지 않음 */
export function falloff(t: number): number {
  return t >= 1 ? 0 : (1 - t * t) ** 2
}

/** 내려 읽을 때 빛이 뒤처지는 거리와 끝에 남는 세기. index.css 의 paint-depth 와 같은 값 */
export const DEPTH = { range: 40, shift: 8, opacity: 0.2 }

/** 그릴 색. 모르는 색은 빼고 같은 색은 한 번만, 셋까지 */
export function paintsToShow(colors: (string | null)[]): PaintColor[] {
  return [...new Set(colors.filter(isPaintColor))].slice(0, 3)
}

/** 견본 색. 실제 차 색이라 불투명·테마 무관(--swatch-*) */
export function swatchVar(color: PaintColor): string {
  return `var(--swatch-${color.toLowerCase()})`
}
