import { describe, expect, it } from 'vitest'

import { niceMax } from '@/shared/lib/niceMax'

describe('niceMax — 축 눈금 올림', () => {
  it('1·2·5 × 10ⁿ 으로 올린다', () => {
    // 대표값 세 개
    expect(niceMax(873)).toBe(1_000)
    expect(niceMax(45_000)).toBe(50_000)
    expect(niceMax(120_000)).toBe(200_000)
  })

  it('이미 눈금 위의 값은 올리지 않는다', () => {
    // 딱 떨어지면 그대로. 올리면 막대가 절반까지만
    expect(niceMax(1_000)).toBe(1_000)
    expect(niceMax(20_000)).toBe(20_000)
    expect(niceMax(50_000)).toBe(50_000)
  })

  it('각 구간의 경계를 넘으면 다음 눈금으로 간다', () => {
    expect(niceMax(1_001)).toBe(2_000)
    expect(niceMax(2_001)).toBe(3_000)
    // 20.7만은 50만이 아니라 30만. 막대가 축의 70%
    expect(niceMax(207_000)).toBe(300_000)
    expect(niceMax(4_500)).toBe(5_000)
    expect(niceMax(5_001)).toBe(6_000)
    expect(niceMax(8_001)).toBe(10_000)
  })

  it('기록이 없어도 0 으로 나누지 않는다', () => {
    // max 가 0 이면 막대 높이 NaN%
    expect(niceMax(0)).toBe(1)
    expect(niceMax(-100)).toBe(1)
  })
})
