import { afterEach, describe, expect, it } from 'vitest'

import { LANGUAGE_STORAGE_KEY, preferencesFrom, readStoredLanguage, storeLanguage } from './preferences'

describe('브라우저 설정 추정', () => {
  it('미국·영국·캐나다는 각자의 통화와 단위', () => {
    expect(preferencesFrom('en-US', 'America/Chicago')).toEqual({
      language: 'EN',
      timeZone: 'America/Chicago',
      currency: 'USD',
      unitSystem: 'MPG_US',
    })
    expect(preferencesFrom('en-GB', 'Europe/London').unitSystem).toBe('MPG_UK')
    expect(preferencesFrom('en-CA', 'America/Toronto').unitSystem).toBe('L_PER_100KM')
  })

  it('한국은 지금과 같은 기본값', () => {
    expect(preferencesFrom('ko-KR', 'Asia/Seoul')).toEqual({
      language: 'KO',
      timeZone: 'Asia/Seoul',
      currency: 'KRW',
      unitSystem: 'KM_PER_L',
    })
  })

  it('일본어·중국어는 그 언어, 번역이 없는 언어는 영어', () => {
    expect(preferencesFrom('ja-JP', 'Asia/Tokyo')).toEqual({
      language: 'JA',
      timeZone: 'Asia/Tokyo',
      currency: 'JPY',
      unitSystem: 'KM_PER_L',
    })
    expect(preferencesFrom('zh-CN', 'Asia/Shanghai')).toMatchObject({ language: 'ZH', currency: 'CNY' })
    // 번체 지역도 간체 화면. 통화는 그 지역
    expect(preferencesFrom('zh-TW', 'Asia/Taipei')).toMatchObject({ language: 'ZH', currency: 'TWD' })
    expect(preferencesFrom('fr-FR', 'Europe/Paris').language).toBe('EN')
  })

  it('지역이 없으면 통화·단위를 추측하지 않는다', () => {
    // en 만으로 US 를 고르면 영국 사용자가 달러·US 갤런으로 시작
    const result = preferencesFrom('en', 'Europe/London')

    expect(result.language).toBe('EN')
    expect(result.currency).toBeUndefined()
    expect(result.unitSystem).toBeUndefined()
  })

  it('번역이 없는 언어는 영어, 목록 밖 지역은 추측하지 않는다', () => {
    const result = preferencesFrom('fr-FR', 'Europe/Paris')

    expect(result.language).toBe('EN')
    expect(result.currency).toBeUndefined()
  })

  it('깨진 태그와 빈 시간대는 보내지 않는다', () => {
    expect(preferencesFrom('!!', '')).toEqual({
      language: undefined,
      timeZone: undefined,
      currency: undefined,
      unitSystem: undefined,
    })
  })
})

describe('로그인 전 언어 기억', () => {
  afterEach(() => localStorage.clear())

  it('저장한 언어를 다시 읽는다', () => {
    storeLanguage('EN')
    expect(readStoredLanguage()).toBe('EN')
    storeLanguage('ZH')
    expect(readStoredLanguage()).toBe('ZH')
  })

  it('모르는 값·빈 값은 없는 것으로 — 브라우저 추정으로 돌아간다', () => {
    expect(readStoredLanguage()).toBeUndefined()
    // 코드는 대문자. 언어 태그(ja)·지원하지 않는 언어는 버림
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'ja')
    expect(readStoredLanguage()).toBeUndefined()
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'FR')
    expect(readStoredLanguage()).toBeUndefined()
  })
})

describe('지역 표 전부', () => {
  it('목록의 지역마다 그 나라 통화와 단위', () => {
    const expected: Record<string, [string, string]> = {
      KR: ['KRW', 'KM_PER_L'],
      JP: ['JPY', 'KM_PER_L'],
      CN: ['CNY', 'L_PER_100KM'],
      TW: ['TWD', 'KM_PER_L'],
      HK: ['HKD', 'L_PER_100KM'],
      SG: ['SGD', 'L_PER_100KM'],
      US: ['USD', 'MPG_US'],
      GB: ['GBP', 'MPG_UK'],
      CA: ['CAD', 'L_PER_100KM'],
      AU: ['AUD', 'L_PER_100KM'],
      NZ: ['NZD', 'L_PER_100KM'],
      IE: ['EUR', 'L_PER_100KM'],
    }
    for (const [region, [currency, unitSystem]] of Object.entries(expected)) {
      const found = preferencesFrom(`en-${region}`, undefined)
      expect([found.currency, found.unitSystem], region).toEqual([currency, unitSystem])
    }
  })

  it('저장 키 이름은 바꾸지 않는다 — 바꾸면 이미 고른 사람의 언어를 잊는다', () => {
    expect(LANGUAGE_STORAGE_KEY).toBe('odolog-language')
  })
})
