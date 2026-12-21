import { describe, expect, it } from 'vitest'

import { fractionDigits, fromMinor, inputStep, isMoney, maxMajor, toMinor } from './money'

describe('통화의 최소 단위', () => {
  it('원화는 소수 자리가 없고 달러는 둘', () => {
    expect(fractionDigits('KRW')).toBe(0)
    expect(fractionDigits('USD')).toBe(2)
    expect(fractionDigits('JPY')).toBe(0)
    // 브라우저 ICU 와 상관없이 ISO 4217. 크롬은 IDR·HUF 를 0 으로 봐서 같은 저장값이 100배로 갈렸다
    expect(fractionDigits('IDR')).toBe(2)
    expect(fractionDigits('HUF')).toBe(2)
    expect(fractionDigits('KWD')).toBe(3)
  })

  it('입력한 주 단위를 최소 단위 정수로', () => {
    // 45.67 * 100 = 4567.000000000001. 반올림 필수
    expect(toMinor(45.67, 'USD')).toBe(4567)
    expect(toMinor(50_000, 'KRW')).toBe(50_000)
  })

  it('최소 단위를 입력칸 값으로 되돌린다', () => {
    expect(fromMinor(4567, 'USD')).toBe(45.67)
    expect(fromMinor(50_000, 'KRW')).toBe(50_000)
  })

  it('step 과 상한이 통화를 따른다', () => {
    expect(inputStep('USD')).toBe(0.01)
    expect(inputStep('KRW')).toBe(1)
    // 서버 상한은 최소 단위 20억(DB INT) — 원화 20억, 달러 2천만
    expect(maxMajor('KRW')).toBe(2_000_000_000)
    expect(maxMajor('USD')).toBe(20_000_000)
    // 2자리 고액권도 정비비 한 번은 넣을 수 있게
    expect(maxMajor('IDR')).toBe(20_000_000)
  })
})

describe('고를 수 있는 통화', () => {
  it('브라우저 목록에 섞인 화폐 아닌 코드(특별인출권·수크레)는 뺀다 — 서버가 400 으로 거절', () => {
    expect(isMoney('USD')).toBe(true)
    expect(isMoney('XAF')).toBe(true)
    expect(isMoney('XDR')).toBe(false)
    expect(isMoney('XSU')).toBe(false)
  })
})

describe('화폐가 아닌 코드 전부', () => {
  it('금·은·시험용·특별인출권 등 열다섯 코드는 하나도 통화로 받지 않는다', () => {
    for (const code of ['XAG', 'XAU', 'XBA', 'XBB', 'XBC', 'XBD', 'XDR', 'XFO', 'XFU', 'XPD', 'XPT', 'XSU', 'XTS', 'XUA', 'XXX']) {
      expect(isMoney(code), code).toBe(false)
    }
    expect(isMoney('XAF')).toBe(true)
  })
})
