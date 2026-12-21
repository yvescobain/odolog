import { cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { SignUpPage } from '@/features/auth/pages/SignUpPage'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/auth/api/endpoints', () => ({ requestSignUpVerification: vi.fn() }))
const auth = { user: null as UserResponse | null, loading: false }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))
const { requestSignUpVerification } = await import('@/features/auth/api/endpoints')

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderPage(overrides = {}) {
  renderWithProviders(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
    overrides,
  )
}

function submit(email: string) {
  fireEvent.change(screen.getByLabelText('이메일'), { target: { value: email } })
  fireEvent.click(screen.getByRole('button', { name: '회원가입' }))
}

describe('SignUpPage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    auth.user = null
    auth.loading = false
    vi.mocked(requestSignUpVerification).mockReset().mockResolvedValue(undefined)
  })

  it('비밀번호 칸이 없다 — 비밀번호는 링크를 연 뒤에 정한다(가입 전 탈취 방지)', () => {
    renderPage()
    expect(document.querySelector('input[type=password]')).toBeNull()
  })

  it('이미 로그인했으면 목록으로', () => {
    auth.user = { email: 'me@odolog.com' } as UserResponse
    renderPage()
    expect(screen.getByTestId('where').textContent).toBe('/vehicles')
  })

  it('지금 화면 언어를 함께 보내고, 가입 여부와 무관하게 같은 안내', async () => {
    renderPage({ language: 'JA' })
    submit('new@odolog.com')

    expect(await screen.findByText(/new@odolog\.com 로 가입 링크를 보냈습니다/)).toBeTruthy()
    expect(requestSignUpVerification).toHaveBeenCalledWith({ email: 'new@odolog.com', language: 'JA' })
    expect(screen.queryByLabelText('이메일')).toBeNull()
  })

  it('다른 주소로 다시 쓸 수 있다', async () => {
    renderPage()
    submit('new@odolog.com')
    fireEvent.click(await screen.findByRole('button', { name: '다른 주소로 가입하기' }))
    expect(screen.getByLabelText('이메일')).toBeTruthy()
  })

  it('요청이 많으면 가입 문구로 몇 분 뒤인지 — 로그인 문구가 아니라', async () => {
    vi.mocked(requestSignUpVerification).mockRejectedValue(
      new ApiError(429, '많음', { code: 'TOO_MANY_SIGNUP_ATTEMPTS', retryAfterMinutes: 4 }),
    )
    renderPage()
    submit('new@odolog.com')

    expect((await screen.findByRole('alert')).textContent).toBe('회원가입 시도가 너무 많습니다. 4분 후 다시 시도해 주세요.')
  })

  it('연결이 안 되면 연결 문구 없이 기본 문구', async () => {
    vi.mocked(requestSignUpVerification).mockRejectedValue(new TypeError('Failed to fetch'))
    renderPage()
    submit('new@odolog.com')

    expect((await screen.findByRole('alert')).textContent).toBe('회원가입에 실패했습니다.')
  })
})

describe('SignUpPage 세션 복구 중', () => {
  afterEach(cleanup)

  it('로그인 여부를 아직 모르면 폼 대신 불러오는 중', () => {
    auth.user = null
    auth.loading = true
    renderPage()
    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.queryByLabelText('이메일')).toBeNull()
    auth.loading = false
  })
})
