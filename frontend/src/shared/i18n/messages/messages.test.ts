import { describe, expect, it } from 'vitest'

import { en } from '@/shared/i18n/messages/en'
import { ja } from '@/shared/i18n/messages/ja'
import { ko } from '@/shared/i18n/messages/ko'
import { zh } from '@/shared/i18n/messages/zh'

/** 문자열이면서 개수({ n, text })로도 읽히는 인자. 사전 함수의 인자는 대개 둘 중 하나 */
function arg(n: number) {
  return Object.assign(new String(String(n)), { n, text: String(n) })
}

type Found = { path: string; fn: (...args: unknown[]) => unknown }

function functionsOf(value: unknown, path = ''): Found[] {
  if (typeof value === 'function') return [{ path, fn: value as Found['fn'] }]
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) => functionsOf(child, path === '' ? key : `${path}.${key}`))
}

const dictionaries = { ko, en, ja, zh }

describe('사전의 문장 함수', () => {
  for (const [language, messages] of Object.entries(dictionaries)) {
    it(`${language}: 모든 함수가 1·2 어느 수로 불러도 빈칸·undefined 없는 문장을 만든다`, () => {
      const found = functionsOf(messages)
      expect(found.length).toBeGreaterThan(50)
      const broken: string[] = []
      for (const { path, fn } of found) {
        for (const n of [1, 2]) {
          const args = Array.from({ length: Math.max(fn.length, 1) }, () => arg(n))
          let result: unknown
          try {
            result = fn(...args)
            // 받은 수를 그대로 돌려주는 함수(count)는 인자 그대로라 문자열로 펼침
            if (result instanceof String) result = result.valueOf()
          } catch (error) {
            broken.push(`${path}(${n}): ${String(error)}`)
            continue
          }
          if (typeof result !== 'string' || result.trim() === '' || /undefined|NaN|\[object/.test(result)) {
            broken.push(`${path}(${n}) → ${JSON.stringify(result)}`)
          }
        }
      }
      expect(broken).toEqual([])
    })
  }

  it('네 사전의 함수 자리가 같다 — 한 언어만 문장 대신 고정 글로 두지 않게', () => {
    const paths = (messages: unknown) => functionsOf(messages).map((found) => found.path).sort()
    expect(paths(en)).toEqual(paths(ko))
    expect(paths(ja)).toEqual(paths(ko))
    expect(paths(zh)).toEqual(paths(ko))
  })

  it('영어는 하나와 여럿을 가른다', () => {
    const one = { n: 1, text: '1' }
    const many = { n: 1200, text: '1,200' }
    expect(en.profile.data.skipped(one)).toContain('1 record ')
    expect(en.profile.data.skipped(many)).toContain('1,200 records')
    expect(en.profile.data.merged(one)).toContain('vehicle ')
    expect(en.profile.data.merged(many)).toContain('vehicles')
  })
})
