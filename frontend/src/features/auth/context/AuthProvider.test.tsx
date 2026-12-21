import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { useAuth } from '@/features/auth/context/AuthContext'
import type { AuthContextValue } from '@/features/auth/context/AuthContext'
import { AuthProvider } from '@/features/auth/context/AuthProvider'
import { ApiError } from '@/shared/api/client'

vi.mock('@/features/auth/api/endpoints', () => ({
  fetchMe: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  signUp: vi.fn(),
  withdraw: vi.fn(),
}))
let unauthorized: () => void = () => {}
vi.mock('@/shared/api/client', async (original) => ({
  ...(await original<typeof import('@/shared/api/client')>()),
  setUnauthorizedHandler: (handler: () => void) => {
    unauthorized = handler
  },
}))
const endpoints = await import('@/features/auth/api/endpoints')

const me = { email: 'me@odolog.com', nickname: '나' } as UserResponse
const other = { email: 'other@odolog.com', nickname: '남' } as UserResponse

const holder: { current: AuthContextValue | null } = { current: null }
function Probe() {
  const value = useAuth()
  useEffect(() => {
    holder.current = value
  })
  const auth = value
  return (
    <p data-testid="state">
      {auth.loading ? 'loading' : (auth.user?.email ?? 'none')} {auth.sessionEnded ? 'ended' : ''} {auth.endedEmail ?? ''}
    </p>
  )
}

function renderProvider() {
  const queryClient = new QueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  )
  return queryClient
}

const state = () => screen.getByTestId('state').textContent?.trim().replace(/\s+/g, ' ')

const auth = () => holder.current as AuthContextValue

describe('AuthProvider', () => {
  afterEach(cleanup)
  beforeEach(() => {
    for (const fn of Object.values(endpoints)) vi.mocked(fn as () => unknown).mockReset()
  })

  it('처음에는 불러오는 중, /me 가 오면 그 사용자', async () => {
    vi.mocked(endpoints.fetchMe).mockResolvedValue(me)
    renderProvider()
    expect(state()).toBe('loading')
    await waitFor(() => expect(state()).toBe('me@odolog.com'))
  })

  it('/me 가 실패하면(401·서버 다운) 비로그인으로 시작', async () => {
    vi.mocked(endpoints.fetchMe).mockRejectedValue(new TypeError('Failed to fetch'))
    renderProvider()
    await waitFor(() => expect(state()).toBe('none'))
  })

  it('늦게 온 첫 /me 는 그 사이 끝난 로그인을 덮지 않는다', async () => {
    let resolveMe: (user: UserResponse) => void = () => {}
    vi.mocked(endpoints.fetchMe).mockReturnValue(new Promise((resolve) => (resolveMe = resolve)))
    vi.mocked(endpoints.login).mockResolvedValue(other)
    renderProvider()

    await act(() => auth().login({ email: 'other@odolog.com', password: 'p' }))
    await act(async () => resolveMe(me))

    expect(state()).toBe('other@odolog.com')
  })

  it('로그인하면 조회 캐시를 비운다 — 앞 계정의 차량이 보이지 않게', async () => {
    vi.mocked(endpoints.fetchMe).mockRejectedValue(new ApiError(401, 'x'))
    vi.mocked(endpoints.login).mockResolvedValue(me)
    const queryClient = renderProvider()
    await waitFor(() => expect(state()).toBe('none'))
    queryClient.setQueryData(['vehicles', 'V1'], 'old account')

    await act(() => auth().login({ email: 'me@odolog.com', password: 'p' }))

    expect(queryClient.getQueryData(['vehicles', 'V1'])).toBeUndefined()
    expect(state()).toBe('me@odolog.com')
  })

  it('가입 완료도 로그인과 같은 상태가 된다', async () => {
    vi.mocked(endpoints.fetchMe).mockRejectedValue(new ApiError(401, 'x'))
    vi.mocked(endpoints.signUp).mockResolvedValue(me)
    renderProvider()
    await waitFor(() => expect(state()).toBe('none'))

    await act(() => auth().completeSignUp({ token: 't', password: 'p', nickname: '나' } as never))
    expect(state()).toBe('me@odolog.com')
  })

  it('세션이 끊기면(401) 사용자를 비우고 끊긴 계정의 주소를 기억, 캐시도 비운다', async () => {
    vi.mocked(endpoints.fetchMe).mockResolvedValue(me)
    const queryClient = renderProvider()
    await waitFor(() => expect(state()).toBe('me@odolog.com'))
    queryClient.setQueryData(['vehicles', 'V1'], 'x')

    act(() => unauthorized())

    expect(state()).toBe('none ended me@odolog.com')
    expect(queryClient.getQueryData(['vehicles', 'V1'])).toBeUndefined()

    act(() => auth().acknowledgeSessionEnded())
    expect(state()).toBe('none me@odolog.com')
  })

  it('로그아웃한 뒤 늦게 온 401 은 끊김으로 보지 않는다', async () => {
    vi.mocked(endpoints.fetchMe).mockResolvedValue(me)
    vi.mocked(endpoints.logout).mockResolvedValue(undefined)
    renderProvider()
    await waitFor(() => expect(state()).toBe('me@odolog.com'))

    const leave = vi.fn()
    await act(() => auth().logout(leave))
    act(() => unauthorized())

    expect(leave).toHaveBeenCalled()
    expect(state()).toBe('none')
  })

  it('로그아웃 요청이 401 이면 이미 끊긴 것이라 성공으로 본다', async () => {
    vi.mocked(endpoints.fetchMe).mockResolvedValue(me)
    vi.mocked(endpoints.logout).mockRejectedValue(new ApiError(401, '끊김'))
    renderProvider()
    await waitFor(() => expect(state()).toBe('me@odolog.com'))

    await act(() => auth().logout(() => {}))
    expect(state()).toBe('none')
  })

  it('로그아웃이 연결 실패면 던지고 로그인 상태를 유지한다 — 서버 세션이 남아 있을 수 있어서', async () => {
    vi.mocked(endpoints.fetchMe).mockResolvedValue(me)
    vi.mocked(endpoints.logout).mockRejectedValue(new TypeError('Failed to fetch'))
    renderProvider()
    await waitFor(() => expect(state()).toBe('me@odolog.com'))

    const leave = vi.fn()
    await expect(auth().logout(leave)).rejects.toThrow('Failed to fetch')
    expect(leave).not.toHaveBeenCalled()
    expect(state()).toBe('me@odolog.com')
  })

  it('탈퇴하면 떠나고 캐시를 비우며, 실패는 그대로 던지고 로그인 상태를 유지한다', async () => {
    vi.mocked(endpoints.fetchMe).mockResolvedValue(me)
    vi.mocked(endpoints.withdraw).mockRejectedValueOnce(new ApiError(401, '틀림', { code: 'WRONG_PASSWORD' }))
    const queryClient = renderProvider()
    await waitFor(() => expect(state()).toBe('me@odolog.com'))

    await expect(auth().withdraw({ password: 'x' }, () => {})).rejects.toBeInstanceOf(ApiError)
    expect(state()).toBe('me@odolog.com')

    vi.mocked(endpoints.withdraw).mockResolvedValue(undefined)
    queryClient.setQueryData(['vehicles', 'V1'], 'x')
    const leave = vi.fn()
    await act(() => auth().withdraw({ password: 'p' }, leave))
    expect(leave).toHaveBeenCalled()
    expect(state()).toBe('none')
    expect(queryClient.getQueryData(['vehicles', 'V1'])).toBeUndefined()
  })

  it('replaceUser 는 서버가 돌려준 사용자로 바꾼다', async () => {
    vi.mocked(endpoints.fetchMe).mockResolvedValue(me)
    renderProvider()
    await waitFor(() => expect(state()).toBe('me@odolog.com'))

    act(() => auth().replaceUser({ ...me, email: 'new@odolog.com' }))
    expect(state()).toBe('new@odolog.com')
  })
})

describe('AuthProvider 늦은 응답', () => {
  afterEach(cleanup)
  beforeEach(() => {
    for (const fn of Object.values(endpoints)) vi.mocked(fn as () => unknown).mockReset()
  })

  it('늦게 실패한 첫 /me 도 그 사이 끝난 로그인을 비우지 않는다', async () => {
    let rejectMe: (error: unknown) => void = () => {}
    vi.mocked(endpoints.fetchMe).mockReturnValue(new Promise((_, reject) => (rejectMe = reject)))
    vi.mocked(endpoints.login).mockResolvedValue(other)
    renderProvider()

    await act(() => auth().login({ email: 'other@odolog.com', password: 'p' }))
    await act(async () => rejectMe(new ApiError(401, 'no')))

    expect(state()).toBe('other@odolog.com')
  })

  it('화면이 사라진 뒤 도착한 /me 는 무시한다', async () => {
    let resolveMe: (user: UserResponse) => void = () => {}
    vi.mocked(endpoints.fetchMe).mockReturnValue(new Promise((resolve) => (resolveMe = resolve)))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderProvider()

    cleanup()
    await act(async () => resolveMe(me))

    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })
})

describe('useAuth 공급자 밖', () => {
  it('AuthProvider 밖에서 부르면 바로 던진다', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    function Outside() {
      useAuth()
      return null
    }
    expect(() => render(<Outside />)).toThrow('AuthProvider')
    error.mockRestore()
  })
})
