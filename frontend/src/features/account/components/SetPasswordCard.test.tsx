import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SetPasswordCard } from '@/features/account/components/SetPasswordCard'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/auth/api/endpoints', () => ({ fetchMe: vi.fn(), requestPasswordReset: vi.fn() }))
const logout = vi.fn(async (leave: () => void) => leave())
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => ({ logout }) }))
const navigate = vi.fn()
vi.mock('react-router', async (original) => ({ ...(await original<object>()), useNavigate: () => navigate }))
const { fetchMe, requestPasswordReset } = await import('@/features/auth/api/endpoints')

describe('SetPasswordCard', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })
  beforeEach(() => {
    vi.mocked(requestPasswordReset).mockReset()
    vi.mocked(fetchMe).mockReset()
    navigate.mockClear()
    logout.mockClear()
  })

  it('내 주소로 링크를 보내고 어디로 갔는지 알린다', async () => {
    vi.mocked(requestPasswordReset).mockResolvedValue(undefined)
    renderWithProviders(<SetPasswordCard email="me@odolog.com" />)
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 정하는 링크 받기' }))

    expect(await screen.findByText(/me@odolog\.com 주소로 보냈습니다/)).toBeTruthy()
    expect(requestPasswordReset).toHaveBeenCalledWith({ email: 'me@odolog.com' })
  })

  it('링크를 보낸 뒤 다른 기기에서 정하면 로그인 화면으로. 연결이 끊긴 것과는 가림', async () => {
    vi.useFakeTimers()
    vi.mocked(requestPasswordReset).mockResolvedValue(undefined)
    vi.mocked(fetchMe).mockRejectedValueOnce(new TypeError('offline')).mockRejectedValue(new ApiError(401, 'x', {}))
    renderWithProviders(<SetPasswordCard email="me@odolog.com" />)
    // 보내기 전에는 묻지 않음
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(fetchMe).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '비밀번호 정하는 링크 받기' }))
    await act(() => vi.advanceTimersByTimeAsync(0))
    await act(() => vi.advanceTimersByTimeAsync(4_100))
    expect(fetchMe).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()

    // 메일을 보고 돌아온 순간에도 바로
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(navigate).toHaveBeenCalledWith('/login', {
      replace: true,
      state: { notice: 'passwordReset', owner: 'me@odolog.com' },
    })
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    expect(logout).toHaveBeenCalledTimes(1)
  })

  it('못 보내면 이유를', async () => {
    vi.mocked(requestPasswordReset).mockRejectedValue(new ApiError(500, 'x', {}))
    renderWithProviders(<SetPasswordCard email="me@odolog.com" />)
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 정하는 링크 받기' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})
