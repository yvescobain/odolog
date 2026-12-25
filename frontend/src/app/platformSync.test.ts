import { describe, expect, it } from 'vitest'

// 백엔드·웹·iOS 가 따로 가진 같은 값. 한쪽만 고치면 화면은 되는데 저장이 안 되거나, 앱에만 이름 없는 값이 뜸
// ?raw 로 읽음(csp.test.ts 와 같음)
import iosErrors from '../../../ios/OdoLog/Shared/API/APIError.swift?raw'
import iosFormat from '../../../ios/OdoLog/Shared/Format/Units.swift?raw'
import iosExpenses from '../../../ios/OdoLog/Features/Expenses/ExpensesAPI.swift?raw'
import iosMaintenance from '../../../ios/OdoLog/Features/Maintenance/MaintenanceAPI.swift?raw'
import iosRenewals from '../../../ios/OdoLog/Features/Renewals/RenewalsAPI.swift?raw'
import iosBodyTypes from '../../../ios/OdoLog/Features/Vehicles/Car/BodyTypeGuess.swift?raw'
import iosVehicles from '../../../ios/OdoLog/Features/Vehicles/VehiclesAPI.swift?raw'
import iosStrings from '../../../ios/OdoLog/Localizable.xcstrings?raw'
import javaExpense from '../../../src/main/java/com/odolog/app/expense/domain/ExpenseCategory.java?raw'
import javaService from '../../../src/main/java/com/odolog/app/maintenance/domain/ServiceType.java?raw'
import javaRenewal from '../../../src/main/java/com/odolog/app/renewal/domain/RenewalKind.java?raw'
import javaUnit from '../../../src/main/java/com/odolog/app/user/domain/UnitSystem.java?raw'
import javaLimits from '../../../src/main/java/com/odolog/app/common/validation/InputLimits.java?raw'
import javaFuelType from '../../../src/main/java/com/odolog/app/vehicle/domain/FuelType.java?raw'
import javaBodyType from '../../../src/main/java/com/odolog/app/vehicle/domain/BodyType.java?raw'
import javaPowertrain from '../../../src/main/java/com/odolog/app/vehicle/domain/Powertrain.java?raw'
import { EXPENSE_CATEGORIES } from '@/features/expenses/api/types'
import { FUEL_TYPES } from '@/features/fuel/api/types'
import { SERVICE_TYPES } from '@/features/maintenance/api/types'
import { RENEWAL_KINDS } from '@/features/renewals/api/types'
import { BODY_TYPES, POWERTRAINS } from '@/features/vehicles/api/types'
import { ERROR_CODES } from '@/shared/api/types'
import { ko } from '@/shared/i18n/messages/ko'
import * as limits from '@/shared/lib/limits'
import { KM_PER_MILE, LITERS_PER_UK_GALLON, LITERS_PER_US_GALLON } from '@/shared/lib/units'

/** 자바 enum 의 상수 이름. 줄 머리의 대문자 이름만 */
function javaEnum(source: string) {
  const body = source.slice(source.indexOf('{'))
  return [...body.matchAll(/^ {4}([A-Z][A-Z0-9_]*)(?:\s*[(,;]|$)/gm)].map(([, name]) => name)
}

/** 'enum 이름: String' 의 원시값 */
function swiftEnum(source: string, name: string) {
  const start = source.indexOf(`enum ${name}: String`)
  expect(start, name).toBeGreaterThanOrEqual(0)
  const body = source.slice(start, source.indexOf('var ', start))
  return [...body.matchAll(/case \w+ = "([^"]+)"/g)].map(([, value]) => value)
}

/** '2_000_000L'·'2 * 1024 * 1024'·'"9999.99"' → 숫자 */
function number(expression: string) {
  return expression.replace(/[_L"]/g, '').split('*').reduce((product, factor) => product * Number(factor), 1)
}
const java = (name: string) => number(new RegExp(` ${name} = ([^;]+);`).exec(javaLimits)?.[1] ?? 'NaN')
const swift = (name: string) => number(new RegExp(`static let ${name} = (.+)`).exec(iosFormat)?.[1] ?? 'NaN')

describe('종류 목록', () => {
  it.each([
    ['정비 종류', javaEnum(javaService), SERVICE_TYPES, swiftEnum(iosMaintenance, 'ServiceType'), ko.serviceTypes],
    ['지출 종류', javaEnum(javaExpense), EXPENSE_CATEGORIES, swiftEnum(iosExpenses, 'ExpenseCategory'), ko.expenseCategories],
    ['일정 종류', javaEnum(javaRenewal), RENEWAL_KINDS, swiftEnum(iosRenewals, 'RenewalKind'), ko.renewalKinds],
    ['단위 체계', javaEnum(javaUnit), Object.keys(ko.units), swiftEnum(iosFormat, 'UnitSystem'), ko.units],
  ])('%s: 서버의 값이 웹·iOS·사전에 모두 있다', (_, server, web, ios, names) => {
    expect(server.length).toBeGreaterThan(3)
    expect([...web].sort()).toEqual([...server].sort())
    expect([...ios].sort()).toEqual([...server].sort())
    expect(Object.keys(names).sort()).toEqual([...server].sort())
  })

  it('차 종류는 서버·웹·사전·iOS 가 같다(그림의 값은 iosCar.test)', () => {
    expect([...BODY_TYPES].sort()).toEqual(javaEnum(javaBodyType).sort())
    expect(Object.keys(ko.vehicles.form.bodyTypes).sort()).toEqual(javaEnum(javaBodyType).sort())
    const ios = /static let all = \[([^\]]+)\]/.exec(iosBodyTypes)?.[1] ?? ''
    // 고르는 칸의 순서까지
    expect([...ios.matchAll(/"([A-Z]+)"/g)].map(([, name]) => name)).toEqual([...BODY_TYPES])
  })

  it('유종·동력도 서버와 같다', () => {
    expect([...FUEL_TYPES].sort()).toEqual(javaEnum(javaFuelType).sort())
    expect([...POWERTRAINS].sort()).toEqual(javaEnum(javaPowertrain).sort())
    for (const fuel of javaEnum(javaFuelType)) expect(iosVehicles).toContain(`"${fuel}"`)
    for (const powertrain of javaEnum(javaPowertrain)) expect(iosVehicles).toContain(`"${powertrain}"`)
  })
})

describe('입력 상한', () => {
  it.each([
    ['MAX_ODOMETER', limits.MAX_ODOMETER, 'maxOdometer'],
    ['MAX_AMOUNT', limits.MAX_AMOUNT, 'maxAmount'],
    ['MAX_LITERS', limits.MAX_LITERS, 'maxLiters'],
    ['MAX_KWH', limits.MAX_KWH, 'maxKwh'],
    ['MAX_EMAIL_LENGTH', limits.MAX_EMAIL_LENGTH, 'maxEmailLength'],
    ['MAX_PHOTO_BYTES', limits.MAX_PHOTO_BYTES, 'maxPhotoBytes'],
    ['MAX_PHOTOS_PER_RECORD', limits.MAX_PHOTOS_PER_RECORD, 'maxPhotosPerRecord'],
    ['MAX_INTERVAL_KM', limits.MAX_INTERVAL_KM, 'maxIntervalKm'],
    ['MAX_INTERVAL_MONTHS', limits.MAX_INTERVAL_MONTHS, 'maxIntervalMonths'],
    ['MAX_RENEWAL_NAME', limits.MAX_RENEWAL_NAME_LENGTH, 'maxRenewalNameLength'],
    ['MAX_SERVICE_TYPE_NAME', limits.MAX_SERVICE_TYPE_NAME_LENGTH, 'maxServiceTypeNameLength'],
    ['MAX_DUE_YEARS_AHEAD', limits.MAX_DUE_YEARS_AHEAD, 'maxDueYearsAhead'],
  ])('%s', (name, web, ios) => {
    expect(java(name)).toBeGreaterThan(0)
    expect(web).toBe(java(name))
    expect(swift(ios)).toBe(java(name))
  })

  it('가져오기 본문 상한과 iOS 의 비밀번호 바이트', () => {
    expect(limits.MAX_BODY_BYTES).toBe(java('MAX_BODY_BYTES'))
    expect(swift('maxPasswordBytes')).toBe(limits.MAX_PASSWORD_BYTES)
  })
})

describe('iOS 앱', () => {
  it('단위 환산 숫자가 웹과 같다 — 다르면 같은 기록이 앱과 웹에서 다르게 보인다', () => {
    expect(swift('kmPerMile')).toBe(KM_PER_MILE)
    expect(swift('litersPerUSGallon')).toBe(LITERS_PER_US_GALLON)
    expect(swift('litersPerUKGallon')).toBe(LITERS_PER_UK_GALLON)
  })

  it('서버의 오류 코드마다 문구가 있다', () => {
    const known = [...iosErrors.matchAll(/case "([A-Z_]+)": ?\n?\s*return/g)].map(([, code]) => code)
    expect(known.sort()).toEqual([...ERROR_CODES].sort())
  })

  const strings = JSON.parse(iosStrings).strings as Record<
    string,
    { localizations?: Record<string, { stringUnit?: { value: string } }> }
  >

  it('모든 문구가 네 언어로 있다. 빠지면 그 문구만 기기 언어로 샌다', () => {
    const missing = Object.entries(strings)
      // 글자 없이 자리표시자·공백뿐인 것은 번역할 것이 없음
      .filter(([key]) => /\p{L}/u.test(key.replace(/%(?:\d+\$)?(?:lld|@|d|f)/g, '')))
      .filter(([, { localizations }]) =>
        ['ko', 'en', 'ja', 'zh-Hans'].some((language) => !localizations?.[language]?.stringUnit?.value),
      )
      .map(([key]) => key)
    expect(missing).toEqual([])
  })

  it('번역마다 자리표시자가 원문과 같다. 다르면 숫자 자리에 엉뚱한 값이 뜨거나 앱이 멈춘다', () => {
    const slots = (text: string) => (text.match(/%(?:\d+\$)?(?:lld|@|d|f)/g) ?? []).map((slot) => slot.replace(/\d+\$/, '')).sort()
    for (const [key, { localizations }] of Object.entries(strings)) {
      for (const [language, { stringUnit }] of Object.entries(localizations ?? {})) {
        if (stringUnit !== undefined) expect(slots(stringUnit.value), `${language}: ${key}`).toEqual(slots(key))
      }
    }
  })
})
