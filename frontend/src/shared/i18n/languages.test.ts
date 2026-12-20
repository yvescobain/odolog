import { afterEach, describe, expect, it, vi } from 'vitest'

import { LANGUAGE_INFO, LANGUAGES, bundledMessages, loadMessages } from '@/shared/i18n/languages'
import { en } from '@/shared/i18n/messages/en'
import { ko } from '@/shared/i18n/messages/ko'
import { isMoney } from '@/shared/lib/money'
import { LANGUAGE_CODES } from '@/shared/lib/preferences'

describe('languages', () => {
  afterEach(() => vi.restoreAllMocks())

  it('고를 수 있는 언어와 표의 언어가 같다', () => {
    expect([...LANGUAGES].sort()).toEqual(Object.keys(LANGUAGE_INFO).sort())
    expect(LANGUAGES).toBe(LANGUAGE_CODES)
  })

  it('첫 번들에는 한국어·영어만 — 일본어·중국어는 고를 때 받는다', () => {
    const bundled = bundledMessages()
    expect(Object.keys(bundled).sort()).toEqual(['EN', 'KO'])
    expect(bundled.KO).toBe(ko)
    expect(bundled.EN).toBe(en)
  })

  it('받는 사전은 그 언어의 사전을 준다', async () => {
    const ja = await loadMessages('JA')
    const zh = await loadMessages('ZH')
    expect(ja).not.toBe(en)
    expect(zh).not.toBe(en)
    expect(ja.languages.JA).toBe('日本語')
  })

  it('번들 사전은 그대로 준다', async () => {
    expect(await loadMessages('KO')).toBe(ko)
  })

  it('받지 못하면(오프라인) 영어로', async () => {
    const original = LANGUAGE_INFO.JA.messages
    LANGUAGE_INFO.JA.messages = () => Promise.reject(new TypeError('Failed to fetch'))
    try {
      expect(await loadMessages('JA')).toBe(en)
    } finally {
      LANGUAGE_INFO.JA.messages = original
    }
  })

  it('언어마다 기본 통화는 받는 통화, 태그는 로케일의 첫 부분', () => {
    for (const code of LANGUAGES) {
      const info = LANGUAGE_INFO[code]
      expect(isMoney(info.currency)).toBe(true)
      expect(info.locale.startsWith(info.tag)).toBe(true)
    }
  })
})
