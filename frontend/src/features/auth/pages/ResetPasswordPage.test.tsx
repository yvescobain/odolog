import { cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage'
import type { UserResponse } from '@/features/auth/api/types'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/auth/api/endpoints', () => ({
  confirmPasswordReset: vi.fn(),
}))

// 로그인 여부와 로그아웃 결과만 바꿔 가며 봄
const auth = { user: null as UserResponse | null, logout: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({
  useAuth: () => auth,
}))

const { confirmPasswordReset } = await import('@/features/auth/api/endpoints')

function renderPage() {
  renderWithProviders(
    <MemoryRouter initialEntries={['/reset-password?token=token123']}>
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/login" element={<p>로그인 화면</p>} />
      </Routes>
    </MemoryRouter>,
  )
  fireEvent.change(screen.getByLabelText('새 비밀번호'), { target: { value: 'newpassword1' } })
  fireEvent.change(screen.getByLabelText('새 비밀번호 확인'), { target: { value: 'newpassword1' } })
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 변경' }))
}

describe('ResetPasswordPage — 재설정 뒤 로그아웃이 실패하면', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(confirmPasswordReset).mockReset().mockResolvedValue(undefined)
    auth.logout.mockReset().mockRejectedValue(new TypeError('Failed to fetch'))
  })

  it('로그인하지 않은 브라우저는 다른 계정 안내 없이 로그인 화면으로', async () => {
    auth.user = null
    renderPage()

    expect(await screen.findByText('로그인 화면')).toBeTruthy()
  })

  it('다른 계정으로 로그인한 브라우저는 그 계정을 로그아웃하라고 알린다', async () => {
    auth.user = { email: 'other@odolog.com' } as UserResponse
    renderPage()

    expect(await screen.findByText(/다른 계정으로 로그인되어 있는데/)).toBeTruthy()
  })
})

describe('ResetPasswordPage — 링크와 입력', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(confirmPasswordReset).mockReset().mockResolvedValue(undefined)
    auth.user = null
    auth.logout.mockReset().mockImplementation(async (leave: () => void) => leave())
  })

  function open(path: string) {
    renderWithProviders(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/login" element={<p>로그인 화면</p>} />
        </Routes>
      </MemoryRouter>,
    )
  }

  function fill(password: string, confirm: string) {
    fireEvent.change(screen.getByLabelText('새 비밀번호'), { target: { value: password } })
    fireEvent.change(screen.getByLabelText('새 비밀번호 확인'), { target: { value: confirm } })
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 변경' }))
  }

  it('토큰 없이 들어오면 폼 대신 다시 받기 안내', () => {
    open('/reset-password')
    expect(screen.getByRole('alert').textContent).toBe('재설정 링크가 올바르지 않습니다.')
    expect(screen.queryByLabelText('새 비밀번호')).toBeNull()
    expect(screen.getByText('재설정 링크 다시 받기')).toBeTruthy()
  })

  it('두 칸이 다르면 보내지 않는다', async () => {
    open('/reset-password?token=token123')
    fill('newpassword1', 'newpassword2')
    expect((await screen.findByRole('alert')).textContent).toBe('새 비밀번호가 서로 다릅니다.')
    expect(confirmPasswordReset).not.toHaveBeenCalled()
  })

  it('주소의 토큰은 주소창에서 지운 뒤에도 그대로 보낸다', async () => {
    open('/reset-password?token=token123')
    fill('newpassword1', 'newpassword1')
    expect(await screen.findByText('로그인 화면')).toBeTruthy()
    expect(confirmPasswordReset).toHaveBeenCalledWith({ token: 'token123', newPassword: 'newpassword1' })
  })

  it('만료·사용된 링크면 폼을 거두고 다시 받기로', async () => {
    vi.mocked(confirmPasswordReset).mockRejectedValue(new ApiError(400, '만료', { code: 'RESET_LINK_INVALID' }))
    open('/reset-password?token=token123')
    fill('newpassword1', 'newpassword1')

    expect(await screen.findByText('재설정 링크 다시 받기')).toBeTruthy()
    expect(screen.queryByLabelText('새 비밀번호')).toBeNull()
  })

  it('그 밖의 실패는 폼을 남기고 알린다', async () => {
    vi.mocked(confirmPasswordReset).mockRejectedValue(new TypeError('Failed to fetch'))
    open('/reset-password?token=token123')
    fill('newpassword1', 'newpassword1')

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByLabelText('새 비밀번호')).toBeTruthy()
    expect(auth.logout).not.toHaveBeenCalled()
  })
})
