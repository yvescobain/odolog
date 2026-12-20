import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PaintGlow } from '@/shared/ui/paint-glow'

function glow(colors: (string | null)[]) {
  const { container } = render(<PaintGlow colors={colors} />)
  return container.firstElementChild as HTMLElement | null
}

const gradients = (element: HTMLElement | null) => (element?.style.background.match(/radial-gradient/g) ?? []).length

describe('PaintGlow', () => {
  afterEach(cleanup)

  it('색을 고른 차가 없으면 그리지 않는다 — 모르는 색도', () => {
    expect(glow([])).toBeNull()
    expect(glow([null, 'PURPLE'])).toBeNull()
  })

  it('한 대면 가운데 하나, 화면 낭독기에는 숨김', () => {
    const element = glow(['RED'])
    expect(gradients(element)).toBe(1)
    expect(element?.style.background).toContain('50% 0%')
    expect(element?.getAttribute('aria-hidden')).toBe('true')
  })

  it('여럿이면 셋까지만 나란히, 겹치는 빛이라 하나씩 옅게', () => {
    const element = glow(['RED', null, 'BLUE', 'GREEN', 'WHITE'])
    expect(gradients(element)).toBe(3)
    expect(element?.style.background).toContain('12% 0%')
    expect(element?.style.background).toContain('88% 0%')
    expect(element?.style.background).toContain('0.7')
  })
})
