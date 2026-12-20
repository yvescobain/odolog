import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Header } from '@/app/layout/Header'
import type { UserResponse } from '@/features/auth/api/types'
import { ThemeProvider } from '@/shared/theme/ThemeProvider'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

const auth = { user: null as UserResponse | null, logout: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))
// 언어 메뉴는 지연 조각. 여기서는 자리만
vi.mock('@/app/layout/LanguageMenu', () => ({ LanguageMenu: () => <span>언어 메뉴</span> }))

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderHeader(path = '/vehicles') {
  window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never
  renderWithProviders(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <Header />
        <Routes>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  )
}

const hrefs = () => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'))

describe('Header', () => {
  afterEach(() => {
    cleanup()
    act(() => onlineManager.setOnline(true))
  })
  beforeEach(() => {
    auth.user = null
    auth.logout.mockReset()
  })

  it('비로그인이면 로그인 링크, 로그인·가입 화면에서는 숨긴다', () => {
    renderHeader('/')
    expect(hrefs()).toContain('/login')
    cleanup()
    renderHeader('/login')
    expect(hrefs()).not.toContain('/login')
    cleanup()
    renderHeader('/signup')
    expect(hrefs()).not.toContain('/login')
  })

  it('로그인하면 닉네임(내 정보로)과 로그아웃', () => {
    auth.user = { email: 'me@odolog.com', nickname: '수인' } as UserResponse
    renderHeader()
    expect(screen.getByText('수인').closest('a')?.getAttribute('href')).toBe('/me')
    expect(screen.getByRole('button', { name: '로그아웃' })).toBeTruthy()
    expect(hrefs()).not.toContain('/login')
  })

  it('로그아웃하면 로그인 화면으로', async () => {
    auth.user = { email: 'me@odolog.com', nickname: '수인' } as UserResponse
    auth.logout.mockImplementation(async (leave: () => void) => leave())
    renderHeader()

    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/login'))
  })

  it('로그아웃이 실패하면 앱 안 알림 창으로 알리고 그 자리에 남는다', async () => {
    auth.user = { email: 'me@odolog.com', nickname: '수인' } as UserResponse
    auth.logout.mockRejectedValue(new TypeError('Failed to fetch'))
    renderHeader()

    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }))
    expect((await screen.findByRole('alertdialog')).textContent).toContain('로그아웃하지 못했습니다')
    expect(screen.getByTestId('where').textContent).toBe('/vehicles')
  })

  it('오프라인이면 안내를 띄운다 — 처음부터 있던 status 상자 안에', () => {
    renderHeader()
    const status = screen.getAllByRole('status').find((element) => element.closest('header'))
    expect(status?.textContent).toBe('')
    act(() => onlineManager.setOnline(false))
    expect(status?.textContent).toContain('오프라인입니다')
  })

  it('언어 메뉴는 로그인 전에도 있다', async () => {
    renderHeader('/')
    expect(await screen.findByText('언어 메뉴')).toBeTruthy()
  })
})
