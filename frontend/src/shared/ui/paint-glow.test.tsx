import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { LIGHTS } from '@/shared/lib/paint'
import { PaintGlow, PaintPreview } from '@/shared/ui/paint-glow'

function glow(colors: (string | null)[]) {
  const { container } = render(<PaintGlow colors={colors} />)
  return container.firstElementChild as HTMLElement
}

/** 배경색이 있는 겹. 차 한 대에 세 겹 */
const painted = (element: HTMLElement) =>
  [...element.querySelectorAll<HTMLElement>('div')].map((div) => div.style.backgroundColor).filter((color) => color !== '')

describe('PaintGlow', () => {
  afterEach(cleanup)

  it('색을 고른 차가 없으면 칠하지 않고 투명한 자리만 — 모르는 색도', () => {
    for (const colors of [[], [null, 'PURPLE']]) {
      const element = glow(colors)
      expect(painted(element)).toEqual([])
      expect((element.firstElementChild as HTMLElement).style.opacity).toBe('0')
      cleanup()
    }
  })

  it('한 대면 세 톤이 겹치고, 화면 낭독기에는 숨김', () => {
    const element = glow(['RED'])
    expect(painted(element)).toEqual(['var(--paint-red-deep)', 'var(--paint-red)', 'var(--paint-red-glint)'])
    expect(element.getAttribute('aria-hidden')).toBe('true')
  })

  it('여럿이면 셋까지만, 같은 색 두 대는 빛 하나', () => {
    expect(painted(glow(['RED', null, 'BLUE', 'GREEN', 'WHITE']))).toHaveLength(3 * LIGHTS.length)
    cleanup()
    expect(painted(glow(['WHITE', 'WHITE']))).toHaveLength(LIGHTS.length)
  })

  it('색이 바뀌어도 같은 겹을 그대로 씀 — 새로 그리면 이어지지 않고 끊겨 보임', () => {
    const { container, rerender } = render(<PaintPreview color={null} />)
    const light = container.querySelectorAll('div')[2]
    rerender(<PaintPreview color="BLUE" />)
    expect(container.querySelectorAll('div')[2]).toBe(light)
    expect(light.style.backgroundColor).toBe('var(--paint-blue-deep)')
  })
})
