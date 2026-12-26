import { describe, expect, it } from 'vitest'

import iosTokens from '../../../../ios/OdoLog/Shared/Design/Tokens.swift?raw'
import css from '@/index.css?raw'
import { PAINT_COLORS, isNearBlack, isPaintColor, paintCss, paintHex, paintOf, swatchVar } from '@/shared/lib/paint'

describe('차 색 견본', () => {
  it('모르는 색·없음은 견본 없음', () => {
    expect(isPaintColor('RED')).toBe(true)
    expect(isPaintColor('PURPLE')).toBe(false)
    expect(isPaintColor(null)).toBe(false)
  })

  it('두 칸을 하나로 — 직접 고른 색이 먼저, 형식이 틀리거나 모르는 이름이면 없음', () => {
    expect(paintOf({ color: null, customColor: '#1F8A8C' })).toBe('#1F8A8C')
    expect(paintOf({ color: 'RED', customColor: null })).toBe('RED')
    // 새 칸이 없던 때의 응답
    expect(paintOf({ color: 'RED' })).toBe('RED')
    expect(paintOf({ color: null, customColor: 'url(x)' })).toBeNull()
    expect(paintOf({ color: 'PURPLE', customColor: null })).toBeNull()
  })

  it('직접 고른 색은 그 값 그대로, 이름 색은 CSS 변수로', () => {
    expect(paintCss('#1F8A8C')).toBe('#1F8A8C')
    expect(paintHex('#1F8A8C')).toBe('#1F8A8C')
    expect(paintCss('RED')).toBe('var(--swatch-red)')
  })

  it('검정에 가까운 색만 테두리를 밝게', () => {
    expect([isNearBlack('BLACK'), isNearBlack('#0A1020'), isNearBlack('GRAY'), isNearBlack('#400000')]).toEqual([true, true, false, false])
  })

  it.each(PAINT_COLORS)('%s 는 index.css 에 있고 iOS 와 같은 값', (color) => {
    const web = new RegExp(`${swatchVar(color).slice(4, -1)}: #([0-9a-f]{6});`).exec(css)?.[1]
    const ios = new RegExp(`case "${color}": return Color\\(UIColor\\(rgb: 0x([0-9A-F]{6})\\)\\)`).exec(iosTokens)?.[1]
    expect(web).toBeDefined()
    expect(ios?.toLowerCase()).toBe(web)
  })
})
