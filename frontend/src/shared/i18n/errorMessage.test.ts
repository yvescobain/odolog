import { describe, expect, it } from 'vitest'

import { ApiError, NETWORK_ERROR_STATUS } from '@/shared/api/client'
import { ERROR_CODES } from '@/shared/api/types'
import { en } from '@/shared/i18n/messages/en'
import { ja } from '@/shared/i18n/messages/ja'
import { ko } from '@/shared/i18n/messages/ko'
import { zh } from '@/shared/i18n/messages/zh'

import { errorMessage } from './errorMessage'

describe('오류 문구', () => {
  it('코드로 언어별 문구를 고른다', () => {
    const error = new ApiError(409, '이미 등록하신 차량 번호입니다: 12가3456', { code: 'PLATE_DUPLICATE' })

    expect(errorMessage(error, ko, 'x')).toBe('이미 등록하신 차량 번호입니다.')
    expect(errorMessage(error, en, 'x')).toBe('You’ve already added a vehicle with this plate.')
  })

  it('칸 이름과 남은 분을 끼워 넣는다', () => {
    const invalid = new ApiError(400, 'nickname: …', { code: 'VALIDATION_FAILED', field: 'nickname' })
    const locked = new ApiError(429, '…', { code: 'TOO_MANY_LOGIN_ATTEMPTS', retryAfterMinutes: 1 })

    expect(errorMessage(invalid, ko, 'x')).toBe('닉네임 값을 확인해 주세요.')
    expect(errorMessage(locked, en, 'x')).toBe('Too many login attempts. Try again in 1 minute.')
  })

  it('프록시가 답한 502·503·504 는 잠시 뒤 다시 하라는 문구 — 배포·재시작 중', () => {
    for (const status of [502, 503, 504]) {
      expect(errorMessage(new ApiError(status, 'HTTP ' + status), ko, 'x')).toBe(ko.errors.unavailable)
    }
    expect(errorMessage(new ApiError(503, 'HTTP 503'), en, 'x')).toBe('The server isn’t responding right now. Please try again in a moment.')
  })

  it('우리 서버가 코드를 실어 보낸 503 은 그 코드의 문구', () => {
    const coded = new ApiError(503, '…', { code: 'LOGIN_REQUIRED' })
    expect(errorMessage(coded, ko, 'x')).toBe(ko.errors.codes.LOGIN_REQUIRED)
  })

  it('서버에 닿지 못했으면 연결 문구, 코드가 없으면 기본 문구', () => {
    expect(errorMessage(new ApiError(NETWORK_ERROR_STATUS, 'network error'), en, 'x')).toBe(en.errors.network)
    // 서버 원문(한국어)을 영어 화면에 흘리지 않음
    expect(errorMessage(new ApiError(500, '내부 오류'), en, 'Couldn’t save.')).toBe('Couldn’t save.')
    expect(errorMessage(new ApiError(501, 'Not Implemented'), en, 'Couldn’t save.')).toBe('Couldn’t save.')
    expect(errorMessage(new TypeError('boom'), ko, '저장에 실패했습니다.')).toBe('저장에 실패했습니다.')
  })
})

describe('모르는 경우', () => {
  it('사전에 없는 코드는 예외 대신 기본 문구', () => {
    // 새 백엔드 + 캐시된 옛 화면. 던지면 저장 버튼이 "저장 중…" 에 멈춤
    const unknown = new ApiError(400, '…', { code: 'SOMETHING_NEW' as never })

    expect(errorMessage(unknown, ko, '저장에 실패했습니다.')).toBe('저장에 실패했습니다.')
  })

  it('칸 이름이 없으면 주어 없는 문장 대신 기본 문구', () => {
    // JSON 자체가 깨지면 서버가 field 없이 MALFORMED_BODY
    const malformed = new ApiError(400, '…', { code: 'MALFORMED_BODY' })

    expect(errorMessage(malformed, en, 'Couldn’t save.')).toBe('Couldn’t save.')
  })
})

describe('번역 누락', () => {
  it('서버의 모든 오류 코드에 두 언어 문구가 있다', () => {
    // 빠지면 그 오류만 대비 문구로 떨어져 무엇이 잘못됐는지 말하지 못함
    for (const code of ERROR_CODES) {
      expect(ko.errors.codes[code], code).toBeDefined()
      expect(en.errors.codes[code], code).toBeDefined()
      expect(ja.errors.codes[code], code).toBeDefined()
      expect(zh.errors.codes[code], code).toBeDefined()
    }
  })

  it('가져오기의 중첩 경로는 마지막 조각으로, 끝내 모르는 칸은 기본 문구', () => {
    const nested = new ApiError(400, '…', {
      code: 'VALIDATION_FAILED',
      field: 'vehicles[0].fuelRecords[3].liters',
    })
    const unknownField = new ApiError(400, '…', { code: 'VALIDATION_FAILED', field: 'vehicles[0]' })

    expect(errorMessage(nested, ko, 'x')).toBe('주유량 값을 확인해 주세요.')
    // 영문 경로를 문장에 넣지 않음
    expect(errorMessage(unknownField, ko, '가져오지 못했습니다.')).toBe('가져오지 못했습니다.')
  })
})

describe('오류 문구 — 남은 분이 빠진 429', () => {
  it('서버가 남은 분을 안 보내면 창 길이(10분)로 말한다', () => {
    const locked = new ApiError(429, '…', { code: 'TOO_MANY_LOGIN_ATTEMPTS' })
    expect(errorMessage(locked, en, 'x')).toBe('Too many login attempts. Try again in 10 minutes.')
  })
})

describe('오류 문구 — 칸 경로의 끝', () => {
  it('사전에 없는 코드는 칸 이름이 있어도 기본 문구 — 없는 함수를 부르지 않는다', () => {
    const unknown = new ApiError(400, '…', { code: 'BRAND_NEW_CODE' as never, field: 'liters' })
    expect(errorMessage(unknown, ko, '기본')).toBe('기본')
  })

  it('두 자리 이상 목록 번호도 떼어 칸 이름을 찾는다', () => {
    const nested = new ApiError(400, '…', { code: 'VALIDATION_FAILED', field: 'vehicles[10].fuelRecords[12].liters' })
    expect(errorMessage(nested, ko, '기본')).toBe('주유량 값을 확인해 주세요.')
    const indexed = new ApiError(400, '…', { code: 'VALIDATION_FAILED', field: 'vehicles[0].odometer[12]' })
    expect(errorMessage(indexed, ko, '기본')).toBe('주행거리 값을 확인해 주세요.')
  })
})

describe('오류 문구 — 우리 오류가 아닌 것', () => {
  it('code 칸이 있어도 ApiError 가 아니면 서버 코드로 읽지 않고 기본 문구', () => {
    const foreign = Object.assign(new Error('x'), { code: 'EMAIL_DUPLICATE', status: 409 })
    expect(errorMessage(foreign, ko, '기본')).toBe('기본')
  })
})
