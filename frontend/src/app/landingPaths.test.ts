import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { pageLanguage, preferredLanding, settleLandingAddress } from '@/app/landingPaths'
import { LANGUAGE_STORAGE_KEY } from '@/shared/lib/preferences'

beforeEach(() => localStorage.clear())
afterEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

function open(address: string) {
  window.history.replaceState(null, '', address)
  settleLandingAddress()
  return window.location.pathname + window.location.hash
}

describe('소개 화면의 주소', () => {
  it('고른 언어가 있으면 첫 화면을 그 언어의 주소로', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'JA')
    expect(open('/')).toBe('/ja')
    // nginx 가 브라우저 언어(영어)로 보낸 것도 고른 언어가 이김
    expect(open('/en#auto')).toBe('/ja')
  })

  it('직접 연 언어 주소는 고른 언어와 달라도 그대로 — 남이 준 링크의 언어를 지킨다', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'JA')
    expect(open('/en')).toBe('/en')
  })

  it('고른 적이 없으면 표시만 떼고 그 자리. 직접 연 첫 화면은 옮기지 않는다', () => {
    expect(open('/en#auto')).toBe('/en')
    // 영어 브라우저로 오는 검색 로봇이 한국어를 읽어야 함
    expect(open('/')).toBe('/')
    expect(preferredLanding('/', '', false)).toBeUndefined()
  })

  it('소개가 아닌 화면의 주소는 건드리지 않는다', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'JA')
    expect(open('/login#auto')).toBe('/login#auto')
  })

  it('안내 글은 한국어뿐이고, 앱 화면은 주소가 언어를 정하지 않는다', () => {
    expect(pageLanguage('/guide/car-log')).toBe('KO')
    expect(pageLanguage('/zh')).toBe('ZH')
    expect(pageLanguage('/vehicles')).toBeUndefined()
  })
})
