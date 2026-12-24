import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LanguageMenu } from '@/app/layout/LanguageMenu'
import type { UserResponse } from '@/features/auth/api/types'
import type { I18nValue } from '@/shared/i18n/I18nContext'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/account/api/endpoints', () => ({
  updateProfile: vi.fn(),
}))

const auth = { user: null as UserResponse | null, replaceUser: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({
  useAuth: () => auth,
}))

const { updateProfile } = await import('@/features/account/api/endpoints')

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderMenu(i18n?: Partial<I18nValue>, path = '/login') {
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <LanguageMenu />
      <Where />
    </MemoryRouter>,
    i18n,
  )
}

function open() {
  // 이름표는 두 언어를 함께 + 지금 언어
  fireEvent.click(screen.getByRole('button', { name: '언어 · Language: 한국어' }))
}

describe('LanguageMenu — 헤더의 지구본 메뉴', () => {
  afterEach(cleanup)

  beforeEach(() => {
    auth.user = null
    auth.replaceUser.mockReset()
    vi.mocked(updateProfile).mockReset()
  })

  it('펼치면 언어마다 자기 글자로 보이고 지금 언어에 표시가 있다', async () => {
    renderMenu()
    open()

    const korean = await screen.findByRole('menuitemradio', { name: '한국어' })
    const english = screen.getByRole('menuitemradio', { name: 'English' })
    expect(korean.getAttribute('aria-checked')).toBe('true')
    expect(english.getAttribute('aria-checked')).toBe('false')
    // 화면 낭독기가 언어 이름을 그 언어로 읽게
    expect(english.getAttribute('lang')).toBe('en')
  })

  it('로그인 전에는 서버에 보내지 않고 화면 언어만 바꾼다', async () => {
    const chooseLanguage = vi.fn()
    renderMenu({ chooseLanguage })
    open()
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'English' }))

    expect(chooseLanguage).toHaveBeenCalledWith('EN')
    expect(updateProfile).not.toHaveBeenCalled()
    expect(screen.getByTestId('where').textContent).toBe('/login')
  })

  it('소개 화면에서는 그 언어의 주소로 옮긴다', async () => {
    renderMenu({ chooseLanguage: vi.fn() }, '/')
    open()
    fireEvent.click(await screen.findByRole('menuitemradio', { name: '日本語' }))
    expect(screen.getByTestId('where').textContent).toBe('/ja')
  })

  it('로그인 뒤에는 계정 설정에 바로 저장한다', async () => {
    auth.user = { language: 'KO' } as UserResponse
    const saved = { language: 'EN' } as UserResponse
    vi.mocked(updateProfile).mockResolvedValue(saved)
    renderMenu()
    open()
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'English' }))

    await waitFor(() => expect(auth.replaceUser).toHaveBeenCalledWith(saved))
    expect(updateProfile).toHaveBeenCalledWith({ language: 'EN' })
  })
})

describe('LanguageMenu 세부', () => {
  afterEach(cleanup)

  beforeEach(() => {
    auth.user = null
    auth.replaceUser.mockReset()
    vi.mocked(updateProfile).mockReset()
  })

  it('지금 언어를 다시 고르면 아무것도 하지 않는다', async () => {
    const chooseLanguage = vi.fn()
    auth.user = { language: 'KO' } as UserResponse
    renderMenu({ chooseLanguage })
    open()
    fireEvent.click(await screen.findByRole('menuitemradio', { name: '한국어' }))

    expect(chooseLanguage).not.toHaveBeenCalled()
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('저장이 실패하면 앱 안 알림으로 알리고 언어를 그대로 둔다', async () => {
    auth.user = { language: 'KO' } as UserResponse
    vi.mocked(updateProfile).mockRejectedValue(new TypeError('Failed to fetch'))
    renderMenu()
    open()
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'English' }))

    expect((await screen.findByRole('alertdialog')).textContent).toContain('언어를 바꾸지 못했습니다.')
    expect(auth.replaceUser).not.toHaveBeenCalled()
    await answerDialog('확인')
  })
})
