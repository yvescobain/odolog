import { describe, expect, it } from 'vitest'

import { energyWord } from '@/features/summary/components/energyWord'
import type { HomeData } from '@/features/summary/api/types'
import type { I18nValue } from '@/shared/i18n/I18nContext'
import { ko } from '@/shared/i18n/messages/ko'

const i18n = { t: ko } as I18nValue
const garage = (...powertrains: string[]) => powertrains.map((powertrain) => ({ powertrain })) as HomeData['vehicles']

describe('홈 합계의 주유 단어', () => {
  it('차고의 동력으로 고른다', () => {
    expect(energyWord(garage('COMBUSTION'), i18n)).toBe('주유')
    expect(energyWord(garage('ELECTRIC'), i18n)).toBe('충전')
    expect(energyWord(garage('ELECTRIC', 'ELECTRIC'), i18n)).toBe('충전')
    expect(energyWord(garage('COMBUSTION', 'ELECTRIC'), i18n)).toBe('주유·충전')
    expect(energyWord(garage('PLUG_IN_HYBRID'), i18n)).toBe('주유·충전')
    expect(energyWord(garage(), i18n)).toBe('주유')
  })
})
