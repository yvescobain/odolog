import { describe, expect, it } from 'vitest'

import java from '../../../../src/main/java/com/odolog/app/user/domain/CompanionShape.java?raw'
import css from '@/index.css?raw'
import { PAINT_COLORS } from '@/shared/lib/paint'
import { COMPANION_PAINT, COMPANION_SHAPES, companionLook } from '@/shared/ui/companion-look'

describe('캐릭터 모양', () => {
  it('없거나 모르는 값은 기본, 숨김은 그대로', () => {
    expect(companionLook(undefined, undefined)).toEqual({ shape: 'DROP', color: 'AUTO' })
    expect(companionLook('DRAGON', 'PINK')).toEqual({ shape: 'DROP', color: 'AUTO' })
    expect(companionLook('NONE', 'RED')).toEqual({ shape: 'NONE', color: 'RED' })
  })

  it('고르는 모양이 서버의 값과 같음', () => {
    expect(java).toContain(`NONE, ${COMPANION_SHAPES.join(', ')};`)
  })

  it.each(PAINT_COLORS)('%s 는 차 색 견본과 같은 값', (color) => {
    expect(css).toContain(`--swatch-${color.toLowerCase()}: ${COMPANION_PAINT[color]};`)
  })
})
