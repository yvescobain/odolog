import { describe, expect, it } from 'vitest'

import { ko } from '@/shared/i18n/messages/ko'
import { MAX_PASSWORD_BYTES, passwordHint, utf8Length } from '@/shared/lib/limits'

describe('utf8Length', () => {
  it('영문 1·한글 3·이모지 4바이트 — maxLength(글자 수)로는 72바이트를 못 지킨다', () => {
    expect(utf8Length('a')).toBe(1)
    expect(utf8Length('가')).toBe(3)
    expect(utf8Length('😀')).toBe(4)
    expect(utf8Length('')).toBe(0)
  })
})

describe('passwordHint', () => {
  it('72바이트까지는 평소 도움말', () => {
    expect(passwordHint('a'.repeat(MAX_PASSWORD_BYTES), ko)).toBe(ko.password.hint)
    expect(passwordHint('가'.repeat(24), ko)).toBe(ko.password.hint)
  })

  it('넘으면 지금 바이트 수까지 알린다 — 한글 25자는 75바이트', () => {
    expect(passwordHint('가'.repeat(25), ko)).toBe(ko.password.tooLong(72, 75))
    expect(passwordHint('a'.repeat(73), ko)).toContain('73')
  })
})
