import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useMediaQuery } from '@/shared/lib/hooks/useMediaQuery'

describe('useMediaQuery', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('맞는지 돌려주고, 창 폭이 바뀌면 다시 읽는다, 떠나면 듣기를 멈춘다', () => {
    let matches = false
    let listener: (() => void) | null = null
    const remove = vi.fn()
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return query === '(min-width: 1024px)' && matches
      },
      addEventListener: (_: string, callback: () => void) => {
        listener = callback
      },
      removeEventListener: remove,
    }))

    const { result, unmount } = renderHook(() => useMediaQuery('(min-width: 1024px)'))
    expect(result.current).toBe(false)

    matches = true
    act(() => listener?.())
    expect(result.current).toBe(true)

    unmount()
    expect(remove).toHaveBeenCalled()
  })

  it('matchMedia 가 없으면 늘 false', () => {
    vi.stubGlobal('matchMedia', undefined)
    const { result, unmount } = renderHook(() => useMediaQuery('(min-width: 1024px)'))
    expect(result.current).toBe(false)
    unmount()
  })
})
