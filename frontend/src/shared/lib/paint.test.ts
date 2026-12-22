import { describe, expect, it } from 'vitest'

import iosTokens from '../../../../ios/OdoLog/Shared/Design/Tokens.swift?raw'
import css from '@/index.css?raw'
import { PAINT_COLORS, PAINT_FINISH, isPaintColor, swatchVar } from '@/shared/lib/paint'

describe('차 색 견본', () => {
  it('모르는 색·없음은 견본 없음', () => {
    expect(isPaintColor('RED')).toBe(true)
    expect(isPaintColor('PURPLE')).toBe(false)
    expect(isPaintColor(null)).toBe(false)
  })

  it.each(PAINT_COLORS)('%s 는 index.css 에 있고 iOS 와 같은 값', (color) => {
    const web = new RegExp(`${swatchVar(color).slice(4, -1)}: #([0-9a-f]{6});`).exec(css)?.[1]
    const ios = new RegExp(`case "${color}": return Color\\(UIColor\\(rgb: 0x([0-9A-F]{6})\\)\\)`).exec(iosTokens)?.[1]
    expect(web).toBeDefined()
    expect(ios?.toLowerCase()).toBe(web)
  })

  it.each(PAINT_COLORS)('%s 의 마감이 iOS 와 같음', (color) => {
    const body = iosTokens.slice(iosTokens.indexOf('static func finish('))
    const ios = new RegExp(`case "${color}": return \\.(\\w+)`).exec(body.slice(0, body.indexOf('static func hex')))?.[1]
    expect(ios ?? 'gloss').toBe(PAINT_FINISH[color])
  })
})
