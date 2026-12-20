import { describe, expect, it } from 'vitest'

import { describeRemaining } from '@/features/renewals/components/renewalText'
import type { I18nValue } from '@/shared/i18n/I18nContext'
import { en } from '@/shared/i18n/messages/en'
import { ko } from '@/shared/i18n/messages/ko'
import { createFormatter } from '@/shared/lib/format'

const korean = {
  t: ko,
  f: createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' }),
} as I18nValue
const english = {
  t: en,
  f: createFormatter({ locale: 'en-US', language: 'EN', unitSystem: 'MPG_US', currency: 'USD' }),
} as I18nValue

describe('일정의 남은 날', () => {
  it('홈 다가오는 정비와 같은 단위로 줄인다', () => {
    expect(describeRemaining(0, korean)).toBe('오늘 마감')
    expect(describeRemaining(5, korean)).toBe('5일 남음')
    expect(describeRemaining(20, korean)).toBe('3주 남음')
    expect(describeRemaining(200, korean)).toBe('7개월 남음')
    // 날 수로만 세면 721일
    expect(describeRemaining(721, korean)).toBe('24개월 남음')
    expect(describeRemaining(800, korean)).toBe('2년 남음')
    expect(describeRemaining(-10, korean)).toBe('10일 지남')
  })

  it('영어는 단·복수를 고른다', () => {
    expect(describeRemaining(1, english)).toBe('1 day left')
    expect(describeRemaining(-45, english)).toBe('6 weeks overdue')
  })
})
