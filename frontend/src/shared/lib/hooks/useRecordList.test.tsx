import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { I18nContext } from '@/shared/i18n/I18nContext'
import type { I18nValue } from '@/shared/i18n/I18nContext'
import { ko } from '@/shared/i18n/messages/ko'
import { createFormatter } from '@/shared/lib/format'
import { useRecordList } from '@/shared/lib/hooks/useRecordList'
import { DialogProvider } from '@/shared/ui/dialog/DialogProvider'

const i18n = {
  language: 'KO',
  locale: 'ko-KR',
  timeZone: 'Asia/Seoul',
  currency: 'KRW',
  unitSystem: 'KM_PER_L',
  t: ko,
  f: createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' }),
  chooseLanguage: () => {},
} as I18nValue

function wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nContext value={i18n}>
      <DialogProvider>{children}</DialogProvider>
    </I18nContext>
  )
}

function setup() {
  const setPage = vi.fn()
  const afterChange = vi.fn(async () => {})
  const hook = renderHook(
    () =>
      useRecordList<{ id: string }>({
        setPage,
        remove: async () => {},
        confirmMessage: '지울까요?',
        failedMessage: '실패',
        afterChange,
        addButtonRef: { current: null },
      }),
    { wrapper },
  )
  return { setPage, afterChange, ...hook }
}

describe('useRecordList', () => {
  it('쪽을 넘기면 수정 폼은 닫고 새 기록 폼은 남긴다', () => {
    const { result, setPage } = setup()

    act(() => result.current.openNew())
    act(() => result.current.changePage(2))
    expect(setPage).toHaveBeenCalledWith(2)
    expect(result.current.editing).toBe('new')

    act(() => result.current.setEditing({ id: 'a' }))
    act(() => result.current.changePage(3))
    expect(result.current.editing).toBe('closed')
  })

  it('새 기록 저장은 첫 쪽으로, 고친 기록 저장은 쪽을 두고 그 행이 빠졌는지 본다', async () => {
    const { result, setPage, afterChange } = setup()

    act(() => result.current.openNew())
    await act(() => result.current.saved(true))
    expect(setPage).toHaveBeenCalledWith(0)
    expect(result.current.editing).toBe('closed')
    expect(result.current.movedAway([{ id: 'x' }])).toBe(false)

    act(() => result.current.setEditing({ id: 'a' }))
    await act(() => result.current.saved(false))
    expect(setPage).toHaveBeenCalledTimes(1)
    expect(afterChange).toHaveBeenCalledTimes(2)
    expect(result.current.movedAway([{ id: 'x' }])).toBe(true)
    expect(result.current.movedAway([{ id: 'a' }])).toBe(false)
  })

  it('지운 행이 없으면 받은 목록을 그대로 돌려준다', () => {
    const { result } = setup()
    const items = [{ id: 'a' }]

    expect(result.current.visible(items)).toBe(items)
    expect(result.current.isDeleting('a')).toBe(false)
  })
})
