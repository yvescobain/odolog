// 숫자·금액·날짜·단위 표기. 사용자 설정(언어·단위·통화)을 받아 만든 한 벌
// 화면은 useI18n().f 로 받음. 여기서는 React 를 모름

import type { Language, UnitSystem } from '@/shared/lib/preferences'
import { fractionDigits, fromMinor } from '@/shared/lib/money'
import {
  distanceUnit,
  efficiencyUnit,
  electricEfficiencyUnit,
  fromKmPerKwh,
  fromKm,
  fromKmPerLiter,
  fromLiters,
  volumeUnit,
} from '@/shared/lib/units'

export interface FormatSettings {
  /** Intl 로케일 태그. ko-KR, en-US, en-GB … */
  locale: string
  language: Language
  unitSystem: UnitSystem
  /** 사용자 통화. 금액마다 따로 넘기지 않을 때의 기본 */
  currency: string
}

/** 이 아래로는 줄이지 않음. 1,873 을 1.9천으로 적으면 눈금과 값이 어긋남 */
const COMPACT_FROM = 10_000

export function createFormatter(settings: FormatSettings) {
  const { locale, language, unitSystem } = settings

  function number(value: number, digits?: number) {
    return new Intl.NumberFormat(
      locale,
      digits === undefined ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits },
    ).format(value)
  }

  // 한국어·일본어·중국어는 붙여 씀(45,000km). 영어는 띄움(45,000 mi)
  function withUnit(value: string, unit: string) {
    return language === 'EN' ? `${value} ${unit}` : `${value}${unit}`
  }

  // 원화를 한국어로 볼 때만 "50,000원". 그 밖은 Intl 기호(₩50,000·$45.67)
  // 자기 나라 돈을 자기 말로 볼 때만 숫자 뒤 글자(50,000원 · 8,000円). 그 밖은 Intl 기호(₩50,000·$45.67·¥80.00)
  // 위안은 소수 둘째 자리까지라 '8,000.00元' 이 어색해 기호 그대로
  function nativeUnit(currency: string) {
    if (language === 'KO' && currency === 'KRW') return '원'
    if (language === 'JA' && currency === 'JPY') return '円'
    return undefined
  }

  function compact(value: number) {
    if (Math.abs(value) < COMPACT_FROM) {
      return number(value)
    }
    return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
  }

  /** 'YYYY-MM-DD' 는 달력 날짜. UTC 로 고정해야 시간대 따라 하루 밀리지 않음 */
  function calendar(value: string) {
    const [year, month, day = 1] = value.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1, day))
  }

  /** 최소 단위 금액. 통화 생략 시 사용자 통화 */
  function money(minor: number, currency = settings.currency) {
    const unit = nativeUnit(currency)
    if (unit !== undefined) {
      return `${number(minor)}${unit}`
    }
    // 소수 자리는 우리 표로. 브라우저 기본값을 쓰면 IDR 이 반올림돼 저장값과 다르게 보임
    const digits = fractionDigits(currency)
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(fromMinor(minor, currency))
  }

  /** 문장 속 개수. 사전이 text 를 찍고 영어는 n 으로 단·복수를 고름. 숫자를 그대로 넣으면 1000 이 쉼표 없이 나감 */
  function count(value: number) {
    return { n: value, text: number(value) }
  }

  return {
    number,
    count,
    compact,

    distanceUnit: distanceUnit(unitSystem),
    volumeUnit: volumeUnit(unitSystem),
    efficiencyUnit: efficiencyUnit(unitSystem),
    electricEfficiencyUnit: electricEfficiencyUnit(unitSystem),

    /** km → 화면 단위 정수 표기(단위 없음). 히어로 숫자용 */
    distanceNumber: (km: number) => number(Math.round(fromKm(unitSystem, km))),
    distance: (km: number) => withUnit(number(Math.round(fromKm(unitSystem, km))), distanceUnit(unitSystem)),

    volumeNumber: (liters: number) => number(fromLiters(unitSystem, liters), 2),
    volume: (liters: number) => `${number(fromLiters(unitSystem, liters), 2)} ${volumeUnit(unitSystem)}`,

    /** km/L → 화면 표기 숫자. 계산 불가(L/100km 에서 0)는 — */
    efficiencyNumber: (kmPerLiter: number, digits = 2) => {
      const value = fromKmPerLiter(unitSystem, kmPerLiter)
      return Number.isFinite(value) ? number(value, digits) : '—'
    },
    efficiency: (kmPerLiter: number, digits = 2) => {
      const value = fromKmPerLiter(unitSystem, kmPerLiter)
      return `${Number.isFinite(value) ? number(value, digits) : '—'} ${efficiencyUnit(unitSystem)}`
    },

    /** 충전량. kWh 는 단위 체계와 무관 */
    energy: (kwh: number) => `${number(kwh, 2)} kWh`,
    /** km/kWh → 화면 표기 숫자 */
    electricEfficiencyNumber: (kmPerKwh: number, digits = 2) => {
      const value = fromKmPerKwh(unitSystem, kmPerKwh)
      return Number.isFinite(value) ? number(value, digits) : '—'
    },
    electricEfficiency: (kmPerKwh: number, digits = 2) => {
      const value = fromKmPerKwh(unitSystem, kmPerKwh)
      return `${Number.isFinite(value) ? number(value, digits) : '—'} ${electricEfficiencyUnit(unitSystem)}`
    },

    money,

    /** 1km 에 든 최소 단위 금액 → 화면 거리 단위당 금액. 마일이면 1마일에 든 금액 */
    costPerDistance: (minorPerKm: number, currency = settings.currency) =>
      money(Math.round(minorPerKm / fromKm(unitSystem, 1)), currency),

    /** 히어로 숫자와 작은 단위를 따로 그릴 때 */
    moneyParts: (minor: number, currency = settings.currency) => ({
      value: number(fromMinor(minor, currency), fractionDigits(currency)),
      unit: nativeUnit(currency) ?? currency,
    }),

    /** 차트 축 눈금. 최소 단위를 주 단위로 바꿔 줄임 */
    compactMoney: (minor: number, currency = settings.currency) => compact(fromMinor(minor, currency)),

    /** 'YYYY-MM-DD'. 한국어 2026. 7. 15. · 미국 7/15/2026 */
    date: (value: string) =>
      new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' })
        .format(calendar(value)),

    /** 'YYYY-MM-DD' 의 월·일만. 좁은 차트 눈금용. 한국어 7. 15. · 미국 7/15 */
    shortDate: (value: string) =>
      new Intl.DateTimeFormat(locale, { month: 'numeric', day: 'numeric', timeZone: 'UTC' }).format(calendar(value)),

    /** 'YYYY-MM' 의 달만. 월별 차트 눈금. 한국어 7월 · 영어 Jul */
    monthTick: (value: string) =>
      new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(calendar(value)),

    /** 'YYYY-MM'. 한국어 2026년 7월 · 영어 July 2026 */
    month: (value: string) =>
      new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' })
        .format(calendar(value)),
  }
}

export type Formatter = ReturnType<typeof createFormatter>

/**
 * 오늘 날짜 YYYY-MM-DD. 시간대를 주면 그 지역의 오늘(서버 판정과 같은 기준)
 * 없으면 브라우저 지역. toISOString() 은 UTC 라 한국에서 오전 9시 전 하루 차이
 */
export function todayString(timeZone?: string) {
  const now = new Date()

  if (timeZone !== undefined) {
    try {
      // en-CA 는 YYYY-MM-DD 순서
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(now)
    } catch {
      // 모르는 시간대면 브라우저 지역으로
    }
  }

  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')

  return `${now.getFullYear()}-${month}-${day}`
}
