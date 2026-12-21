import { describe, expect, it } from 'vitest'

import type { I18nValue } from '@/shared/i18n/I18nContext'
import { readableDuration } from '@/shared/i18n/duration'
import { ko } from '@/shared/i18n/messages/ko'
import { createFormatter } from '@/shared/lib/format'

const i18n = {
  t: ko,
  f: createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' }),
} as I18nValue

describe('readableDuration — 홈 정비·일정이 같은 단위로 말하게', () => {
  it.each([
    [0, '0일'],
    [13, '13일'],
    [14, '2주'],
    [59, '8주'],
    [60, '2개월'],
    [365, '12개월'],
    [715, '23개월'],
    [716, '2년'],
    [729, '2년'],
    [730, '2년'],
    [1100, '3년'],
    [3650, '10년'],
  ])('%i일 → %s', (days, expected) => {
    expect(readableDuration(days, i18n)).toBe(expected)
  })

  it('큰 수는 쉼표를 넣는다', () => {
    expect(readableDuration(400_000, i18n)).toBe('1,095년')
  })
})
