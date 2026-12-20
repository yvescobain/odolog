import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PageResponse } from '@/shared/api/types'
import { usePageInRange } from '@/shared/lib/hooks/usePageInRange'

function page(items: number[], pageNo: number, totalPages: number): PageResponse<number> {
  return { items, page: pageNo, size: 20, totalElements: totalPages * 20, totalPages, hasNext: pageNo < totalPages - 1 }
}

describe('usePageInRange', () => {
  afterEach(cleanup)

  it('범위를 넘어 빈 쪽이면 마지막 쪽으로', () => {
    const setPage = vi.fn()
    renderHook(() => usePageInRange(page([], 5, 3), setPage))
    expect(setPage).toHaveBeenCalledWith(2)
  })

  it('전부 지워 쪽이 0개면 첫 쪽으로', () => {
    const setPage = vi.fn()
    renderHook(() => usePageInRange(page([], 1, 0), setPage))
    expect(setPage).toHaveBeenCalledWith(0)
  })

  it('첫 쪽이 비었거나 행이 있거나 아직 안 받았으면 그대로', () => {
    const setPage = vi.fn()
    renderHook(() => usePageInRange(page([], 0, 0), setPage))
    renderHook(() => usePageInRange(page([1], 3, 5), setPage))
    renderHook(() => usePageInRange(null, setPage))
    expect(setPage).not.toHaveBeenCalled()
  })
})
