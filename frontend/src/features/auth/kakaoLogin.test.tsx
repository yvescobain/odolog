import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { keepKakaoReturn, readKakaoReturn } from '@/features/auth/kakaoReturn'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { SignUpPage } from '@/features/auth/pages/SignUpPage'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

const auth = { user: null as UserResponse | null, loading: false, login: vi.fn(), acknowledgeSessionEnded: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/features/auth/api/kakao', () => ({
  fetchKakaoStatus: vi.fn(),
  KAKAO_START_URL: '/api/auth/kakao/start',
}))
const { fetchKakaoStatus } = await import('@/features/auth/api/kakao')

function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{pathname + search}</p>
}

function open(entry: string | { pathname: string; state: unknown }) {
  renderWithProviders(
    <MemoryRouter initialEntries={[entry]}>
      <Where />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent

describe('카카오 로그인 — 로그인·가입 화면', () => {
  afterEach(cleanup)
  beforeEach(() => {
    sessionStorage.clear()
    auth.user = null
    vi.mocked(fetchKakaoStatus).mockReset().mockResolvedValue({ enabled: true })
  })

  it('로그인·가입 화면에 카카오로 가는 버튼이 있다', async () => {
    open('/login')
    expect((await screen.findByRole('link', { name: '카카오 로그인' })).getAttribute('href')).toBe('/api/auth/kakao/start')
    cleanup()

    open('/signup')
    expect((await screen.findByRole('link', { name: '카카오로 시작하기' })).getAttribute('href')).toBe('/api/auth/kakao/start')
  })

  it('서버에 키가 없거나 묻지 못하면 버튼이 없다', async () => {
    vi.mocked(fetchKakaoStatus).mockResolvedValue({ enabled: false })
    open('/login')
    await waitFor(() => expect(fetchKakaoStatus).toHaveBeenCalled())
    expect(screen.queryByRole('link', { name: '카카오 로그인' })).toBeNull()
    cleanup()

    vi.mocked(fetchKakaoStatus).mockRejectedValue(new Error('down'))
    open('/login')
    await waitFor(() => expect(fetchKakaoStatus).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('link', { name: '카카오 로그인' })).toBeNull()
  })

  it.each([
    ['failed', '카카오로 로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'],
    ['email', '카카오계정에 인증된 이메일이 없어 로그인할 수 없습니다. 카카오에서 이메일을 인증하거나 이메일로 가입해 주세요.'],
    ['linked', '같은 이메일의 계정이 이미 다른 카카오계정과 연결되어 있습니다. 이메일과 비밀번호로 로그인해 주세요.'],
    ['busy', '로그인 시도가 너무 많습니다. 10분 뒤 다시 시도해 주세요.'],
    ['whatever', '카카오로 로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'],
  ])('돌아온 이유(%s)를 알리고 주소에서는 지운다', async (reason, message) => {
    open(`/login?social=${reason}`)
    expect(screen.getByRole('alert').textContent).toBe(message)
    await waitFor(() => expect(where()).toBe('/login'))
    expect(screen.getByRole('alert').textContent).toBe(message)
  })

  it('비밀번호가 틀리면 카카오로 가입했을 수 있다고 누구에게나 알린다. 다른 실패나 카카오가 꺼졌을 때는 없음', async () => {
    const hint = '카카오로 가입했다면 카카오 버튼으로 로그인해 주세요.'
    async function fail(code: 'LOGIN_FAILED' | 'TOO_MANY_LOGIN_ATTEMPTS') {
      auth.login.mockReset().mockRejectedValue(new ApiError(401, 'x', { code }))
      open('/login')
      await waitFor(() => expect(fetchKakaoStatus).toHaveBeenCalled())
      fireEvent.change(screen.getByLabelText('이메일'), { target: { value: 'a@odolog.com' } })
      fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'wrong' } })
      fireEvent.click(screen.getByRole('button', { name: '로그인' }))
      await screen.findByRole('alert')
    }
    await fail('LOGIN_FAILED')
    expect(await screen.findByText(hint)).toBeTruthy()
    cleanup()
    await fail('TOO_MANY_LOGIN_ATTEMPTS')
    expect(screen.queryByText(hint)).toBeNull()
    cleanup()
    vi.mocked(fetchKakaoStatus).mockResolvedValue({ enabled: false })
    await fail('LOGIN_FAILED')
    expect(screen.queryByText(hint)).toBeNull()
  })

  it('취소는 오류가 아니라 안내로', () => {
    open('/login?social=cancelled')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('카카오 로그인을 취소했습니다.')).toBeTruthy()
  })

  it('카카오에 다녀와도 보던 화면으로 돌아가고, 기억은 지운다', async () => {
    open({ pathname: '/login', state: { from: '/vehicle-invitations/accept?token=t', owner: 'me@odolog.com' } })
    const link = await screen.findByRole('link', { name: '카카오 로그인' })
    // jsdom 은 페이지 이동을 못 함
    link.addEventListener('click', (event) => event.preventDefault())
    fireEvent.click(link)
    cleanup()

    auth.user = { email: 'Me@odolog.com' } as UserResponse
    open('/login')
    expect(where()).toBe('/vehicle-invitations/accept?token=t')
    expect(readKakaoReturn()).toBeNull()
  })

  it('다른 계정으로 들어왔으면 앞 계정의 주소 대신 목록으로', () => {
    keepKakaoReturn({ from: '/vehicles/V1', owner: 'me@odolog.com' })
    auth.user = { email: 'other@odolog.com' } as UserResponse
    open('/login')
    expect(where()).toBe('/vehicles')
  })

  it('다른 사이트 주소나 깨진 값은 돌아갈 자리로 쓰지 않는다', () => {
    keepKakaoReturn({ from: '//evil.example' })
    expect(readKakaoReturn()).toBeNull()
    keepKakaoReturn({ from: 'https://evil.example' })
    expect(readKakaoReturn()).toBeNull()
    sessionStorage.setItem('odolog-kakao-return', '{')
    expect(readKakaoReturn()).toBeNull()
  })
})
