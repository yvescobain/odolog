import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { FOLD_SIZE, useFoldedRows } from '@/shared/lib/hooks/useFoldedRows'

const rows = (...ids: string[]) => ids.map((id) => ({ id }))

function setup(items: { id: string }[], enabled = true) {
  return renderHook(
    (props: { items: { id: string }[]; enabled: boolean }) =>
      useFoldedRows({ items: props.items, total: props.items.length, enabled: props.enabled }),
    { initialProps: { items, enabled } },
  )
}

describe('useFoldedRows', () => {
  it('많으면 최근 몇 건만, 펼치면 전부', () => {
    const { result } = setup(rows('a', 'b', 'c', 'd'))
    expect(result.current.rows).toHaveLength(FOLD_SIZE)
    act(() => result.current.toggle())
    expect(result.current.rows).toHaveLength(4)
    expect(result.current.folded).toBe(false)
  })

  it('적거나 거르는 중이면 접지 않는다', () => {
    expect(setup(rows('a', 'b', 'c')).result.current.foldable).toBe(false)
    expect(setup(rows('a', 'b', 'c', 'd'), false).result.current.rows).toHaveLength(4)
  })

  it('새 기록이 맨 위에 들어가면 접힌 채, 접힌 쪽(옛 날짜)에 들어가면 펼쳐 보인다', () => {
    const { result, rerender } = setup(rows('a', 'b', 'c', 'd'))
    act(() => result.current.watch(null))
    expect(result.current.folded).toBe(true)
    rerender({ items: rows('new', 'a', 'b', 'c', 'd'), enabled: true })
    expect(result.current.folded).toBe(true)

    act(() => result.current.watch(null))
    rerender({ items: rows('new', 'a', 'b', 'c', 'old', 'd'), enabled: true })
    expect(result.current.folded).toBe(false)
  })

  it('고친 기록이 접힌 쪽으로 옮겨 가면 펼쳐 보인다', () => {
    const { result, rerender } = setup(rows('a', 'b', 'c', 'd'))
    act(() => result.current.watch('a'))
    expect(result.current.folded).toBe(true)
    rerender({ items: rows('b', 'c', 'd', 'a'), enabled: true })
    expect(result.current.folded).toBe(false)
  })
})
