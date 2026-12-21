import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { PageResponse } from '@/shared/api/types'
import { useShownPage } from '@/shared/lib/hooks/useShownPage'

function pageOf(page: number, items: string[], totalPages: number): PageResponse<string> {
  return { items, page, size: 10, totalElements: items.length + page * 10, totalPages, hasNext: page < totalPages - 1 }
}

type Props = { page: number; data: PageResponse<string> | undefined; isError: boolean; error: unknown }

function render(initial: Props, setPage: (next: unknown) => void) {
  return renderHook(
    (props: Props) =>
      useShownPage({ ...props, setPage, isPlaceholderData: false, refetch: () => {} }),
    { initialProps: initial },
  )
}

describe('useShownPage', () => {
  it('옮긴 쪽을 못 받으면 받아 둔 쪽으로 되돌린다', () => {
    const setPage = vi.fn()
    const { rerender } = render({ page: 1, data: pageOf(1, ['a'], 3), isError: false, error: null }, setPage)

    rerender({ page: 2, data: undefined, isError: true, error: new Error('500') })

    expect(setPage).toHaveBeenCalledWith(1)
  })

  it('받아 둔 쪽이 범위 밖의 빈 쪽이면 되돌리지 않는다. 앞 쪽과 끝없이 오가지 않게', () => {
    const setPage = vi.fn()
    // 마지막 쪽을 다 지운 뒤 다시 읽은 빈 쪽
    const { rerender, result } = render({ page: 2, data: pageOf(2, [], 2), isError: false, error: null }, setPage)

    // usePageInRange 가 앞 쪽으로 보냈는데 그 조회가 실패
    rerender({ page: 1, data: undefined, isError: true, error: new Error('500') })

    expect(setPage).not.toHaveBeenCalled()
    expect(result.current.error).toBeInstanceOf(Error)
  })
})

describe('useShownPage 쪽 옮기기', () => {
  function renderWith(props: Props, refetch: () => void, setPage: (next: unknown) => void) {
    return renderHook(() => useShownPage({ ...props, setPage, isPlaceholderData: false, refetch }))
  }

  it('보이는 쪽 기준으로 옮긴다', () => {
    const setPage = vi.fn()
    const refetch = vi.fn()
    const { result } = renderWith({ page: 1, data: pageOf(1, ['a'], 3), isError: false, error: null }, refetch, setPage)

    result.current.changePage((current) => current + 1)

    expect(setPage).toHaveBeenCalledWith(2)
    expect(refetch).not.toHaveBeenCalled()
  })

  it('같은 쪽이면 아무것도 안 하고, 그 쪽의 재조회가 실패한 상태면 다시 읽는다', () => {
    const setPage = vi.fn()
    const refetch = vi.fn()
    const ok = renderWith({ page: 1, data: pageOf(1, ['a'], 3), isError: false, error: null }, refetch, setPage)
    ok.result.current.changePage((current) => current)
    expect(setPage).not.toHaveBeenCalled()
    expect(refetch).not.toHaveBeenCalled()

    const failed = renderWith({ page: 0, data: undefined, isError: true, error: new Error('500') }, refetch, setPage)
    failed.result.current.changePage((current) => current)
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(setPage).not.toHaveBeenCalled()
  })

  it('받아 둔 쪽이 없으면 지금 쪽 기준이고 오류는 그대로 내보낸다', () => {
    const error = new Error('500')
    const { result } = renderWith({ page: 0, data: undefined, isError: true, error }, () => {}, vi.fn())

    expect(result.current.shown).toBeUndefined()
    expect(result.current.error).toBe(error)
  })
})
