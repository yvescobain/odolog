import { afterEach, describe, expect, it, vi } from 'vitest'

import { createFormatter, todayString } from './format'

const korean = createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' })
const american = createFormatter({ locale: 'en-US', language: 'EN', unitSystem: 'MPG_US', currency: 'USD' })
const british = createFormatter({ locale: 'en-GB', language: 'EN', unitSystem: 'MPG_UK', currency: 'GBP' })

describe('숫자·단위 표기', () => {
  it('한국어는 지금까지와 같다', () => {
    expect(korean.number(45000)).toBe('45,000')
    expect(korean.distance(45000)).toBe('45,000km')
    expect(korean.money(50000)).toBe('50,000원')
  })

  it('미국은 마일·달러, 금액은 센트에서 달러로', () => {
    // 저장은 km. 16,093km = 10,000mi
    expect(american.distance(16093)).toBe('10,000 mi')
    expect(american.money(4567)).toBe('$45.67')
    expect(american.volume(37.85)).toBe('10.00 gal')
  })

  it('영국은 마일이지만 주유는 리터', () => {
    expect(british.volume(32.45)).toBe('32.45 L')
    expect(british.efficiencyUnit).toBe('mpg')
  })

  it('일본어는 엔을 円 로 붙여 쓰고, 중국어는 위안을 기호로', () => {
    const japanese = createFormatter({ locale: 'ja-JP', language: 'JA', unitSystem: 'KM_PER_L', currency: 'JPY' })
    const chinese = createFormatter({ locale: 'zh-CN', language: 'ZH', unitSystem: 'L_PER_100KM', currency: 'CNY' })

    expect(japanese.distance(45000)).toBe('45,000km')
    expect(japanese.money(8000)).toBe('8,000円')
    expect(japanese.moneyParts(8000)).toEqual({ value: '8,000', unit: '円' })
    expect(japanese.compact(320_000)).toBe('32万')
    // 위안은 소수 둘째 자리. 저장은 펀(최소 단위)
    expect(chinese.money(800000)).toBe('¥8,000.00')
    expect(chinese.distance(45000)).toBe('45,000km')
    // 한국어 화면의 엔은 기호
    expect(korean.money(8000, 'JPY')).toContain('8,000')
    expect(korean.money(8000, 'JPY')).not.toContain('円')
  })

  it('기록의 통화가 사용자 통화와 달라도 그 기록의 통화로', () => {
    // 한국어 화면에서 달러 기록
    expect(korean.money(4567, 'USD')).toContain('45.67')
    expect(korean.moneyParts(4567, 'USD')).toEqual({ value: '45.67', unit: 'USD' })
    expect(korean.moneyParts(50000)).toEqual({ value: '50,000', unit: '원' })
  })
})

describe('축 눈금 줄이기', () => {
  it('한국어는 만·억, 영어는 K·M', () => {
    expect(korean.compact(320_000)).toBe('32만')
    expect(korean.compact(150_000_000)).toBe('1.5억')
    expect(american.compact(320_000)).toBe('320K')
  })

  it('1만 미만은 줄이지 않는다', () => {
    // 1,873 을 1.9천으로 줄이면 눈금과 실제 값 불일치
    expect(korean.compact(1_873)).toBe('1,873')
    expect(american.compact(9_999)).toBe('9,999')
  })

  it('금액 눈금은 주 단위로', () => {
    // 3,200,000 센트 = $32,000
    expect(american.compactMoney(3_200_000)).toBe('32K')
  })
})

describe('날짜 표기', () => {
  it('한국어는 점, 미국은 월/일/년', () => {
    expect(korean.date('2026-07-15')).toBe('2026. 7. 15.')
    expect(american.date('2026-07-15')).toBe('7/15/2026')
  })

  it('월 이름', () => {
    expect(korean.month('2026-07')).toBe('2026년 7월')
    expect(american.month('2026-01')).toBe('January 2026')
  })
})

describe('todayString — UTC 함정', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  /** 인자는 지역 시각. 표준시대와 무관한 결과 */
  function freezeLocal(year: number, month: number, day: number, hour: number, minute: number) {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(year, month - 1, day, hour, minute))
  }

  it('자정 직후에도 오늘이다', () => {
    // toISOString() 은 UTC 기준. 동쪽(UTC+)에서 하루 전
    freezeLocal(2026, 7, 15, 0, 0)
    expect(todayString()).toBe('2026-07-15')
  })

  it('자정 직전에도 오늘이다', () => {
    // 서쪽(UTC-)에서는 하루 뒤
    freezeLocal(2026, 7, 15, 23, 59)
    expect(todayString()).toBe('2026-07-15')
  })

  it('한 자리 월·일에 0 을 채운다', () => {
    // 백엔드 LocalDate·<input type=date> 공통 형식 YYYY-MM-DD
    freezeLocal(2026, 1, 5, 12, 0)
    expect(todayString()).toBe('2026-01-05')
  })

  it('시간대를 주면 그 지역의 오늘', () => {
    // UTC 2026-09-29 12:00 = 서울 29일 21시 = 오클랜드 30일 01시. 서버 UserToday 와 같은 기준
    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.UTC(2026, 8, 29, 12, 0)))
    expect(todayString('Asia/Seoul')).toBe('2026-09-29')
    expect(todayString('Pacific/Auckland')).toBe('2026-09-30')
  })
})

describe('부피·연비·전비 표기', () => {
  const ko = createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' })
  const per100 = createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'L_PER_100KM', currency: 'KRW' })
  const us = createFormatter({ locale: 'en-US', language: 'EN', unitSystem: 'MPG_US', currency: 'USD' })

  it('부피는 둘째 자리까지, 갤런으로 바꿔 숫자만도', () => {
    expect(ko.volumeNumber(32.456)).toBe('32.46')
    expect(us.volumeNumber(37.85)).toBe('10.00')
    expect(us.volume(37.85)).toBe('10.00 gal')
  })

  it('연비는 자릿수를 고를 수 있고, 계산 불가(L/100km 에서 0)는 —', () => {
    expect(ko.efficiencyNumber(12.345, 1)).toBe('12.3')
    expect(ko.efficiency(12.345)).toBe('12.35 km/L')
    expect(per100.efficiencyNumber(0)).toBe('—')
    expect(per100.efficiency(0)).toBe('— L/100km')
    expect(per100.efficiency(10)).toBe('10.00 L/100km')
  })

  it('전비도 같은 규칙, kWh 는 단위 체계와 무관', () => {
    expect(ko.energy(42.5)).toBe('42.50 kWh')
    expect(us.energy(42.5)).toBe('42.50 kWh')
    expect(ko.electricEfficiencyNumber(6.234, 1)).toBe('6.2')
    expect(ko.electricEfficiency(6.234)).toBe('6.23 km/kWh')
    expect(per100.electricEfficiencyNumber(0)).toBe('—')
    expect(per100.electricEfficiency(0)).toMatch(/^— /)
  })

  it('거리 숫자는 정수로 반올림', () => {
    expect(ko.distanceNumber(12345.6)).toBe('12,346')
    expect(us.distanceNumber(16093.44)).toBe('10,000')
  })
})

describe('표기 세부', () => {
  const japanese = createFormatter({ locale: 'ja-JP', language: 'JA', unitSystem: 'KM_PER_L', currency: 'JPY' })

  it('원·円 은 자기 말로 자기 돈을 볼 때만, 다른 통화는 기호', () => {
    expect(korean.money(1250, 'USD')).toBe('US$12.50')
    expect(japanese.money(50000, 'KRW')).toBe('₩50,000')
    expect(american.money(50000, 'KRW')).not.toContain('원')
    expect(american.money(8000, 'JPY')).not.toContain('円')
  })

  it('딱 1만부터 줄인다', () => {
    expect(korean.compact(10_000)).toBe('1만')
    expect(american.compact(10_000)).toBe('10K')
  })

  it('차트 눈금은 월·일만, 달 이름만', () => {
    expect(korean.shortDate('2026-07-15')).toBe('7. 15.')
    expect(american.shortDate('2026-07-15')).toBe('7/15')
    expect(korean.monthTick('2026-07')).toBe('7월')
    expect(american.monthTick('2026-07')).toBe('Jul')
  })

  it('거리당 비용은 화면 단위로. 1km 에 10센트면 1마일에 16센트', () => {
    expect(korean.costPerDistance(83.33)).toBe('83원')
    expect(american.costPerDistance(10)).toBe('$0.16')
    // 통화는 차 주인의 것이라 보는 사람의 통화와 다를 수 있음
    expect(american.costPerDistance(100, 'KRW')).toBe('₩161')
  })
})
