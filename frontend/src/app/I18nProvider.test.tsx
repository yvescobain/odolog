import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '@/app/I18nProvider'
import type { UserResponse } from '@/features/auth/api/types'
import { useI18n } from '@/shared/i18n/I18nContext'
import { LANGUAGE_STORAGE_KEY } from '@/shared/lib/preferences'

const auth = { user: null as UserResponse | null }
vi.mock('@/features/auth/context/AuthContext', () => ({
  useAuth: () => auth,
}))

/** 지금 언어의 '로그인' 과 영어로 바꾸는 단추 */
function Probe() {
  const { t, chooseLanguage } = useI18n()
  return (
    <>
      <p>{t.header.login}</p>
      <button type="button" onClick={() => chooseLanguage('EN')}>
        choose-en
      </button>
    </>
  )
}

function renderApp() {
  return render(
    <I18nProvider>
      <Probe />
    </I18nProvider>,
  )
}

/** 사전 조각을 실제로 받아 변환하는 시간. 기본 1초는 전체 실행의 부하에서 가끔 넘침 */
const DICTIONARY_LOAD = { timeout: 5000 }

describe('화면 언어 — 계정 설정 > 고른 언어 > 브라우저 추정', () => {
  beforeEach(() => {
    auth.user = null
    // 브라우저는 한국어
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ko-KR')
  })

  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('로그인 전에 고르면 화면이 그 언어가 되고 기억된다', () => {
    renderApp()
    expect(screen.getByText('로그인')).toBeTruthy()

    fireEvent.click(screen.getByText('choose-en'))

    expect(screen.getByText('Log in')).toBeTruthy()
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('EN')
    expect(document.documentElement.lang).toBe('en')
  })

  it('다시 와도 고른 언어로 열린다 — 브라우저 추정보다 우선', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'EN')
    renderApp()

    expect(screen.getByText('Log in')).toBeTruthy()
  })

  it('로그인하면 계정 언어가 이기고, 그 언어를 기억해 로그아웃 뒤에도 유지된다', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'KO')
    auth.user = { language: 'EN' } as UserResponse
    const { rerender } = renderApp()
    expect(screen.getByText('Log in')).toBeTruthy()
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('EN')

    auth.user = null
    rerender(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    )
    expect(screen.getByText('Log in')).toBeTruthy()
  })
})

/** 공급값 전부를 글자로 */
function Values() {
  const { t, language, locale, currency, unitSystem, timeZone, chooseLanguage } = useI18n()
  return (
    <>
      <p data-testid="values">{[language, locale, currency, unitSystem, timeZone].join('|')}</p>
      <p>{t.header.login}</p>
      <button type="button" onClick={() => chooseLanguage('JA')}>
        choose-ja
      </button>
      <button type="button" onClick={() => chooseLanguage('ZH')}>
        choose-zh
      </button>
      <button type="button" onClick={() => chooseLanguage('EN')}>
        choose-en
      </button>
    </>
  )
}

function renderValues() {
  return render(
    <I18nProvider>
      <Values />
    </I18nProvider>,
  )
}

describe('언어·단위·통화·시간대 공급', () => {
  beforeEach(() => {
    auth.user = null
  })

  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('계정이 있으면 계정의 통화·단위·시간대를 쓴다', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ko-KR')
    auth.user = { language: 'KO', currency: 'EUR', unitSystem: 'L_PER_100KM', timeZone: 'Europe/Paris' } as UserResponse
    renderValues()

    expect(screen.getByTestId('values').textContent).toBe('KO|ko-KR|EUR|L_PER_100KM|Europe/Paris')
  })

  it('모르는 브라우저 언어·지역이면 영어와 그 언어의 기본 통화·단위, 시간대를 모르면 UTC', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('fr')
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({} as Intl.ResolvedDateTimeFormatOptions)
    renderValues()

    expect(screen.getByTestId('values').textContent).toBe('EN|en-US|USD|L_PER_100KM|UTC')
  })

  it('브라우저와 같은 언어면 그 지역 표기를 살린다(en-GB)', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-GB')
    renderValues()

    expect(screen.getByTestId('values').textContent).toMatch(/^EN\|en-GB\|GBP\|MPG_UK\|/)
  })

  it('첫 번들 밖 언어는 받는 동안 앞 언어 그대로, 받으면 바뀌고 문서 언어·제목도 따라간다', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ko-KR')
    renderValues()

    fireEvent.click(screen.getByText('choose-ja'))
    // 받는 동안은 한국어
    expect(screen.getByText('로그인')).toBeTruthy()
    expect(await screen.findByText('ログイン', undefined, DICTIONARY_LOAD)).toBeTruthy()
    // 글자가 그려진 뒤 효과에서 바뀜. 바로 보면 가끔 앞섬
    await waitFor(() => expect(document.documentElement.lang).toBe('ja'))
    expect(screen.getByTestId('values').textContent).toMatch(/^JA\|ja-JP\|/)
  })

  it('받는 사이 다른 언어를 고르면 늦게 온 앞 사전으로 덮지 않는다', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ko-KR')
    renderValues()

    fireEvent.click(screen.getByText('choose-zh'))
    fireEvent.click(screen.getByText('choose-en'))
    expect(screen.getByText('Log in')).toBeTruthy()
    // 중국어 사전이 도착할 시간
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.getByText('Log in')).toBeTruthy()
    expect(document.documentElement.lang).toBe('en')
  })

  it('처음부터 받지 않은 언어로 열리면 받을 때까지 아무것도 그리지 않는다', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ko-KR')
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'ZH')
    const { container } = renderValues()

    expect(container.textContent).toBe('')
    expect(await screen.findByText('登录', undefined, DICTIONARY_LOAD)).toBeTruthy()
    // 글자가 그려진 뒤 효과에서 바뀜. 바로 보면 가끔 앞섬
    await waitFor(() => expect(document.documentElement.lang).toBe('zh'))
  })
})

