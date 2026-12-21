import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useI18n } from '@/shared/i18n/I18nContext'
import { useDialog } from '@/shared/ui/dialog/dialog-context'

describe('공급자 밖에서 부른 훅', () => {
  // 던진 오류를 React 가 콘솔에 다시 찍음
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('useI18n·useDialog 는 공급자 밖이면 바로 던진다 — 빈 값으로 조용히 그리지 않게', () => {
    expect(() => renderHook(() => useI18n())).toThrow('I18nProvider')
    expect(() => renderHook(() => useDialog())).toThrow('DialogProvider')
  })
})
