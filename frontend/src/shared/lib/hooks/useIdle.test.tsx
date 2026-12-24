import { act, cleanup, fireEvent, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useIdle } from '@/shared/lib/hooks/useIdle'

describe('useIdle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

  it('만지지 않으면 정한 시간 뒤에 쉬고, 만지면 깨어나 처음부터 다시 센다', () => {
    const { result } = renderHook(() => useIdle(1000, 'awake'))
    pass(900)
    fireEvent.pointerMove(window)
    pass(900)
    expect(result.current).toBe(false)
    pass(100)
    expect(result.current).toBe(true)
    fireEvent.scroll(window)
    expect(result.current).toBe(false)
  })

  it('쉬는 중에도 표정이 바뀌면 깨어난다', () => {
    const { result, rerender } = renderHook(({ mood }) => useIdle(1000, mood), { initialProps: { mood: 'awake' } })
    pass(1000)
    expect(result.current).toBe(true)
    rerender({ mood: 'happy' })
    expect(result.current).toBe(false)
    pass(1000)
    expect(result.current).toBe(true)
  })
})
