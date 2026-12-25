import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

const auth = {
  user: null as UserResponse | null,
  loading: false,
  login: vi.fn(),
  acknowledgeSessionEnded: vi.fn(),
}
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderLogin(state?: unknown) {
  renderWithProviders(
    <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

function submit(email: string, password = 'password1') {
  fireEvent.change(screen.getByLabelText('이메일'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: '로그인' }))
}

describe('LoginPage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    auth.user = null
    auth.loading = false
    auth.login.mockReset().mockResolvedValue(undefined)
    auth.acknowledgeSessionEnded.mockReset()
  })

  it('세션 복구 중에는 폼을 그리지 않는다 — 비밀번호 관리자가 잠깐 보인 폼을 채우지 않게', () => {
    auth.loading = true
    renderLogin()
    expect(screen.queryByLabelText('비밀번호')).toBeNull()
  })

  it('이미 로그인했으면 돌아갈 곳으로 바로', () => {
    auth.user = { email: 'me@odolog.com' } as UserResponse
    renderLogin({ from: '/vehicles/V1' })
    expect(screen.getByTestId('where').textContent).toBe('/vehicles/V1')
  })

  it('로그인하면 보내 온 주소로, 없으면 차량 목록으로', async () => {
    renderLogin({ from: '/vehicles/V1' })
    submit('me@odolog.com')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/vehicles/V1'))
    expect(auth.login).toHaveBeenCalledWith({ email: 'me@odolog.com', password: 'password1' })

    cleanup()
    renderLogin()
    submit('me@odolog.com')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/vehicles'))
  })

  it('끊긴 세션과 같은 계정(대소문자·공백 무시)이면 그 주소로 돌아간다', async () => {
    renderLogin({ from: '/vehicles/V1', notice: 'sessionEnded', owner: 'Me@Odolog.com' })
    submit(' me@odolog.com ')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/vehicles/V1'))
  })

  it('다른 계정으로 로그인하면 앞 계정의 주소 대신 목록으로', async () => {
    renderLogin({ from: '/vehicles/V1', notice: 'sessionEnded', owner: 'me@odolog.com' })
    submit('other@odolog.com')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/vehicles'))
  })

  it('세션이 끊겨 왔으면 이유를 알리고 그 표시를 끈다', () => {
    renderLogin({ from: '/', notice: 'sessionEnded' })
    expect(screen.getByText(/로그인이 끝났습니다/)).toBeTruthy()
    expect(auth.acknowledgeSessionEnded).toHaveBeenCalled()
  })

  it('비밀번호를 막 정했으면 그 주소를 채우고, 세션이 끊긴 경우에는 비워 둔다', () => {
    renderLogin({ notice: 'passwordReset', owner: 'me@odolog.com' })
    expect((screen.getByLabelText('이메일') as HTMLInputElement).value).toBe('me@odolog.com')
    cleanup()
    renderLogin({ from: '/', notice: 'sessionEnded', owner: 'me@odolog.com' })
    expect((screen.getByLabelText('이메일') as HTMLInputElement).value).toBe('')
  })

  it('재설정 뒤에 왔으면 새 비밀번호로 로그인하라고, 세션 표시는 건드리지 않는다', () => {
    renderLogin({ notice: 'passwordReset' })
    expect(screen.getByText('비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.')).toBeTruthy()
    expect(auth.acknowledgeSessionEnded).not.toHaveBeenCalled()
  })

  it('틀리면 서버가 통일한 문구, 버튼은 다시 눌린다', async () => {
    auth.login.mockRejectedValue(new ApiError(401, '실패', { code: 'LOGIN_FAILED' }))
    renderLogin()
    submit('me@odolog.com', 'wrong')

    expect((await screen.findByRole('alert')).textContent).toBe('이메일 또는 비밀번호가 올바르지 않습니다.')
    expect((screen.getByRole('button', { name: '로그인' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('잠겼으면 몇 분 뒤인지', async () => {
    auth.login.mockRejectedValue(
      new ApiError(429, '많음', { code: 'TOO_MANY_LOGIN_ATTEMPTS', retryAfterMinutes: 9 }),
    )
    renderLogin()
    submit('me@odolog.com')

    expect((await screen.findByRole('alert')).textContent).toBe('로그인 시도가 너무 많습니다. 9분 후 다시 시도해 주세요.')
  })

  it('가입·재설정으로 가는 길이 있다', () => {
    renderLogin()
    const hrefs = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('/signup')
    expect(hrefs).toContain('/forgot-password')
  })
})
