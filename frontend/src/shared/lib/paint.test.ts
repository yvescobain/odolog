import { describe, expect, it } from 'vitest'

import css from '@/index.css?raw'
import { PAINT_COLORS, paintVar, swatchVar } from '@/shared/lib/paint'

/*
  차 색 빛 위에서도 보조 글자(muted)가 AA(4.5)를 넘는지
  가장 위 글자(눈썹) 자리의 빛은 최대의 80% 안쪽 — 그 자리로 잼
*/
const TEXT_POSITION = 0.8

type Rgb = [number, number, number]

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`)
  return css.slice(start, css.indexOf('\n}', start))
}

function hex(value: string): Rgb {
  const n = Number.parseInt(value.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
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

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const themes = [
  { name: 'light', selector: ':root', background: hex('#f4f4f6'), text: [0, 0, 0] as Rgb, alpha: 0.56 },
  { name: 'dark', selector: ':root.dark', background: hex('#17171a'), text: [255, 255, 255] as Rgb, alpha: 0.5 },
]

describe('차 색 빛', () => {
  for (const theme of themes) {
    for (const color of PAINT_COLORS) {
      it(`${theme.name} ${color} 위의 muted 글자가 AA 를 넘는다`, () => {
        const pattern = new RegExp(`--paint-${color.toLowerCase()}: color-mix\\(in srgb, (#[0-9a-f]{6}) (\\d+)%, transparent\\);`)
        const match = pattern.exec(block(theme.selector))
        expect(match, `${theme.selector} 의 --paint-${color.toLowerCase()}`).not.toBeNull()
        const [, paint, percent] = match!
        const ground = mix(hex(paint), theme.background, (Number(percent) / 100) * TEXT_POSITION)
        expect(contrast(mix(theme.text, ground, theme.alpha), ground)).toBeGreaterThanOrEqual(4.5)
      })
    }
  }
})

describe('차 색 변수 이름', () => {
  it('빛은 --paint-, 견본은 --swatch- 에 소문자 색 이름 — index.css 에 그 변수가 있다', () => {
    expect(paintVar('SILVER')).toBe('var(--paint-silver)')
    expect(swatchVar('SILVER')).toBe('var(--swatch-silver)')
    for (const color of PAINT_COLORS) {
      expect(css, color).toContain(paintVar(color).slice(4, -1) + ':')
      expect(css, color).toContain(swatchVar(color).slice(4, -1) + ':')
    }
  })
})
