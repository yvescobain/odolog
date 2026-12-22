import { describe, expect, it } from 'vitest'

import iosLayout from '../../../../ios/OdoLog/Shared/Design/PaintGlow.swift?raw'
import iosTokens from '../../../../ios/OdoLog/Shared/Design/Tokens.swift?raw'
import css from '@/index.css?raw'
import { DEPTH, LIGHTS, PAINT_COLORS, PLACEMENTS, falloff, paintLevelVar, paintVar, paintsToShow, swatchVar } from '@/shared/lib/paint'
import type { PaintColor, PaintTone, Span } from '@/shared/lib/paint'

/*
  차 색 빛을 실제 배치 그대로 합성해 글자 자리마다 대비를 잼
  보조 글자(muted)는 머리말 왼쪽(좁은 화면은 전체), 본문 글자(foreground)는 어디서나, 헤더 글자는 유리 80% 위
*/
type Rgb = [number, number, number]
type Paint = Record<PaintTone, Rgb> & { level: number }

const REM = 16
const TONES: PaintTone[] = ['deep', 'core', 'glint']

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`)
  return css.slice(start, css.indexOf('\n}', start))
}

function hex(value: string): Rgb {
  const n = Number.parseInt(value.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function variable(source: string, reference: string): string {
  const name = reference.slice(4, -1)
  const match = new RegExp(`${name}: ([^;]+);`).exec(source)
  expect(match, name).not.toBeNull()
  return match![1]
}

function readPaint(source: string, color: PaintColor): Paint {
  const tones = Object.fromEntries(TONES.map((tone) => [tone, hex(variable(source, paintVar(color, tone)))]))
  return { ...(tones as Record<PaintTone, Rgb>), level: Number(variable(source, paintLevelVar(color))) }
}

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function mix(top: Rgb, bottom: Rgb, alpha: number): Rgb {
  return [0, 1, 2].map((i) => top[i] * alpha + bottom[i] * (1 - alpha)) as Rgb
}

function contrast(text: Rgb, alpha: number, ground: Rgb): number {
  const [hi, lo] = [luminance(mix(text, ground, alpha)), luminance(ground)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function span({ cqw, rem }: Span, width: number, scale = 1): number {
  const [a, b] = [(cqw * scale * width) / 100, rem * scale * REM]
  return cqw < 0 ? Math.max(a, b) : Math.min(a, b)
}

/** 화면 한 점에 닿는 빛. 차마다 세 겹의 세기(색과 무관) */
function lightsAt(count: number, width: number, x: number, docY: number, scroll: number): number[][] {
  const progress = Math.min(1, scroll / (DEPTH.range * REM))
  const y = docY - DEPTH.shift * REM * progress
  return PLACEMENTS[count].map((place) =>
    LIGHTS.map((light) => {
      const dx = (x - width / 2 - span(light.x, width) - span(place.x, width)) / span(light.rx, width, place.scale)
      const dy = (y - light.y * REM) / span(light.ry, width, place.scale)
      return light.alpha * falloff(Math.hypot(dx, dy))
    }),
  )
}

/** 그 빛을 받은 바닥색. PaintGlow 가 그리는 순서와 같음 */
function groundUnder(paints: Paint[], background: Rgb, alphas: number[][], fade: number): Rgb {
  return paints.reduce((below, paint, index) => {
    // 한 대의 세 겹을 먼저 합친 뒤 묶음째 세기를 곱함(CSS 의 묶음 투명도)
    let color: Rgb = [0, 0, 0]
    let alpha = 0
    LIGHTS.forEach((light, layer) => {
      const a = alphas[index][layer]
      if (a === 0) return
      const next = a + alpha * (1 - a)
      color = [0, 1, 2].map((i) => (paint[light.tone][i] * a + color[i] * alpha * (1 - a)) / next) as Rgb
      alpha = next
    })
    return alpha === 0 ? below : mix(color, below, alpha * paint.level * PLACEMENTS[paints.length][index].strength * fade)
  }, background)
}

const themes = [
  { name: 'light', selector: ':root', background: hex('#f4f4f6'), text: [0, 0, 0] as Rgb, foreground: 0.7, muted: 0.56, card: 0.72 },
  { name: 'dark', selector: ':root.dark', background: hex('#17171a'), text: [255, 255, 255] as Rgb, foreground: 0.72, muted: 0.5, card: 0.05 },
]

/*
  보조 글자가 놓이는 자리(왼쪽 끝부터 right 까지, 아래로는 끝까지)와 홈 오른쪽의 조용한 버튼 줄
  좁은 화면은 첫 줄(돌아가기·분류)이 왼쪽 반, 홈의 버튼 줄부터 폭 전체
*/
const screens = [
  { width: 390, muted: [{ top: 104, right: 215 }, { top: 125, right: 390 }], action: null },
  { width: 768, muted: [{ top: 150, right: 480 }], action: { top: 180, left: 560 } },
  { width: 1280, muted: [{ top: 156, right: 500 }], action: { top: 185, left: 1030 } },
  { width: 1920, muted: [{ top: 156, right: 820 }], action: { top: 185, left: 1350 } },
]

type Sample = { alphas: number[][]; fade: number; header: boolean; foreground: boolean; muted: boolean; card: boolean }

/** 글자가 놓이는 자리들과 그곳의 빛. 색과 무관해 대수마다 한 번만 계산(조합 시험이 느려지지 않게) */
function sampleScreen(count: number): Sample[] {
  const samples: Sample[] = []
  for (const { width, muted, action } of screens) {
    const textTop = muted[0].top
    for (const scroll of [0, 120, 240, 400]) {
      const fade = 1 - (1 - DEPTH.opacity) * Math.min(1, scroll / (DEPTH.range * REM))
      for (let x = 0; x <= width; x += width / 24) {
        for (let y = 12 + scroll; y <= 620; y += 20) {
          const alphas = lightsAt(count, width, x, y, scroll)
          // 빛이 닿지 않는 자리는 평소 바닥이라 잴 것이 없음
          if (alphas.flat().every((alpha) => alpha === 0)) continue
          samples.push({
            alphas,
            fade,
            header: y < 80 + scroll,
            foreground: y >= textTop,
            muted:
              muted.some((zone) => y >= zone.top && x <= zone.right) ||
              (action !== null && y >= action.top && x >= action.left),
            // 카드는 머리말 아래부터. 폭 전체에 보조 글자
            card: y >= textTop + 170,
          })
        }
      }
    }
  }
  return samples
}

const samplesByCount: Record<number, Sample[]> = { 1: sampleScreen(1), 2: sampleScreen(2), 3: sampleScreen(3) }

/** 이 조합에서 가장 나쁜 대비가 기준의 몇 배인지. 1 이상이면 통과 */
function worst(paints: Paint[], theme: (typeof themes)[number]): number {
  let result = Infinity
  const check = (alpha: number, on: Rgb) => (result = Math.min(result, contrast(theme.text, alpha, on) / 4.5))
  for (const sample of samplesByCount[paints.length]) {
    const ground = groundUnder(paints, theme.background, sample.alphas, sample.fade)
    if (sample.header) check(theme.foreground, mix(theme.background, ground, 0.8))
    // 같은 자리면 muted 가 더 빡빡해 foreground 는 따로 재지 않음
    if (sample.muted) check(theme.muted, ground)
    else if (sample.foreground) check(theme.foreground, ground)
    if (sample.card) check(theme.muted, mix([255, 255, 255], ground, theme.card))
  }
  return result
}

describe('차 색 빛 위의 글자 대비', () => {
  for (const theme of themes) {
    const source = block(theme.selector)
    for (const color of PAINT_COLORS) {
      it(`${theme.name} ${color} 한 대`, () => {
        expect(worst([readPaint(source, color)], theme)).toBeGreaterThanOrEqual(1)
      })
    }

    it(`${theme.name} 여러 대 — 두 대·세 대의 모든 조합`, () => {
      const paints = PAINT_COLORS.map((color) => readPaint(source, color))
      const failed: string[] = []
      paints.forEach((a, i) =>
        paints.forEach((b, j) => {
          if (i === j) return
          if (worst([a, b], theme) < 1) failed.push(`${PAINT_COLORS[i]} ${PAINT_COLORS[j]}`)
          // 셋째 자리는 둘째와 같은 세기라, 둘째·셋째에 이웃한 색을 돌려 넣어 대표로 봄
          const k = (j + 1) % paints.length
          if (k !== i && worst([a, b, paints[k]], theme) < 1) failed.push(`${PAINT_COLORS[i]} ${PAINT_COLORS[j]} ${PAINT_COLORS[k]}`)
        }),
      )
      expect(failed).toEqual([])
    }, 20_000)
  }
})

describe('그릴 색 고르기', () => {
  it('모르는 색·없음은 빼고, 같은 색은 한 번만, 셋까지', () => {
    expect(paintsToShow([null, 'PURPLE'])).toEqual([])
    expect(paintsToShow(['WHITE', 'WHITE', null, 'RED'])).toEqual(['WHITE', 'RED'])
    expect(paintsToShow(['RED', 'BLUE', 'GREEN', 'WHITE'])).toEqual(['RED', 'BLUE', 'GREEN'])
  })
})

describe('차 색 변수 이름', () => {
  it('빛은 --paint-, 견본은 --swatch- 에 소문자 색 이름 — index.css 에 그 변수가 있다', () => {
    expect(paintVar('SILVER')).toBe('var(--paint-silver)')
    expect(paintVar('SILVER', 'glint')).toBe('var(--paint-silver-glint)')
    expect(swatchVar('SILVER')).toBe('var(--swatch-silver)')
    for (const color of PAINT_COLORS) {
      expect(css, color).toContain(swatchVar(color).slice(4, -1) + ':')
    }
  })
})

describe('iOS 와 같은 값', () => {
  it('색마다 세 톤과 세기(라이트·다크)', () => {
    for (const color of PAINT_COLORS) {
      const expected = themes.map(({ selector }) => {
        const source = block(selector)
        const [core, glint, deep] = (['core', 'glint', 'deep'] as const).map(
          (tone) => `0x${variable(source, paintVar(color, tone)).slice(1).toUpperCase()}`,
        )
        return `.init(core: ${core}, glint: ${glint}, deep: ${deep}, level: ${variable(source, paintLevelVar(color))})`
      })
      expect(iosTokens, color).toMatch(
        new RegExp(`"${color}": \\(\\s*${expected.map((line) => line.replace(/[.()]/g, '\\$&')).join(',\\s*')}\\s*\\)`),
      )
    }
  })

  it('빛의 배치', () => {
    const swift = ({ cqw, rem }: Span) => `Span(percent: ${cqw}, rem: ${rem})`
    for (const { tone, x, y, rx, ry, alpha } of LIGHTS) {
      expect(iosLayout).toContain(`tone: .${tone}, x: ${swift(x)}, y: ${y}, rx: ${swift(rx)}, ry: ${swift(ry)}, alpha: ${alpha})`)
    }
    for (const { x, scale, strength } of Object.values(PLACEMENTS).flat()) {
      expect(iosLayout).toContain(`Placement(x: ${swift(x)}, scale: ${scale}, strength: ${strength})`)
    }
  })

  it('내려 읽을 때의 움직임이 index.css 와도 같다', () => {
    expect(css).toContain(`animation-range: 0 ${DEPTH.range}rem`)
    expect(css).toMatch(new RegExp(`translateY\\(${DEPTH.shift}rem\\);\\s*opacity: ${DEPTH.opacity};`))
    expect(iosLayout).toContain(`scrolled / ${DEPTH.range * REM}`)
    expect(iosLayout).toContain(`y: ${DEPTH.shift * REM} * progress`)
    expect(iosLayout).toContain(`1 - ${1 - DEPTH.opacity} * progress`)
  })
})
