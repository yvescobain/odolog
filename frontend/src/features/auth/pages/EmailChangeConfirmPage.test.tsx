import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EmailChangeConfirmPage } from '@/features/auth/pages/EmailChangeConfirmPage'
import { confirmEmailChange, fetchMe } from '@/features/auth/api/endpoints'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

const auth = { user: null as { email: string } | null, replaceUser: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({
  useAuth: () => auth,
}))

vi.mock('@/features/auth/api/endpoints', () => ({
  confirmEmailChange: vi.fn(),
  fetchMe: vi.fn(),
}))

function renderPage(entry = '/email-change/confirm?token=token123') {
  renderWithProviders(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/email-change/confirm" element={<EmailChangeConfirmPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('EmailChangeConfirmPage — 새 주소로 받은 링크', () => {
  afterEach(cleanup)

  beforeEach(() => {
    auth.user = null
    auth.replaceUser.mockReset()
    vi.mocked(confirmEmailChange).mockReset().mockResolvedValue(undefined)
    vi.mocked(fetchMe).mockReset()
  })

  it('열기만 해서는 바꾸지 않는다 — 메일 검사기가 링크를 미리 열어도 그대로', () => {
    renderPage()

    expect(screen.getByRole('button', { name: '주소 바꾸기' })).toBeTruthy()
    expect(confirmEmailChange).not.toHaveBeenCalled()
  })

  it('버튼을 누르면 링크의 토큰으로 바꾸고, 로그인 전이면 로그인으로 안내한다', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '주소 바꾸기' }))

    expect(await screen.findByText('로그인하기')).toBeTruthy()
    expect(confirmEmailChange).toHaveBeenCalledWith({ token: 'token123' })
    expect(fetchMe).not.toHaveBeenCalled()
  })

  it('로그인해 있으면 사용자 정보를 다시 읽어 새 주소로 바꾼다', async () => {
    auth.user = { email: 'old@odolog.com' }
    const updated = { email: 'new@odolog.com' }
    vi.mocked(fetchMe).mockResolvedValue(updated as never)
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '주소 바꾸기' }))

    expect(await screen.findByText('내 정보로')).toBeTruthy()
    await waitFor(() => expect(auth.replaceUser).toHaveBeenCalledWith(updated))
  })

  it('만료·사용된 링크면 버튼 대신 다시 요청하라는 안내가 보인다', async () => {
    vi.mocked(confirmEmailChange).mockRejectedValue(
      new ApiError(401, 'expired', { code: 'EMAIL_CHANGE_LINK_INVALID', message: 'expired' }),
    )
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '주소 바꾸기' }))

    expect(await screen.findByText('주소 변경 링크가 만료되었거나 이미 사용되었습니다. 내 정보에서 다시 요청해 주세요.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '주소 바꾸기' })).toBeNull()
  })

  it('토큰 없이 들어오면 처음부터 안내만 보인다', () => {
    renderPage('/email-change/confirm')

    expect(screen.queryByRole('button', { name: '주소 바꾸기' })).toBeNull()
  })
})

describe('EmailChangeConfirmPage 실패', () => {
  afterEach(cleanup)

  beforeEach(() => {
    auth.user = null
    vi.mocked(confirmEmailChange).mockReset()
    vi.mocked(fetchMe).mockReset()
  })

  it('링크 밖의 실패(그 사이 새 주소로 가입된 계정 409)는 버튼을 남기고 그 문구', async () => {
    vi.mocked(confirmEmailChange).mockRejectedValue(new ApiError(409, '중복', { code: 'EMAIL_DUPLICATE' }))
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: '주소 바꾸기' }))

    expect((await screen.findByRole('alert')).textContent).toBe('이미 가입된 이메일입니다.')
    expect(screen.getByRole('button', { name: '주소 바꾸기' })).toHaveProperty('disabled', false)
  })

  it('연결이 끊기면 기본 실패 문구', async () => {
    vi.mocked(confirmEmailChange).mockRejectedValue(new TypeError('Failed to fetch'))
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: '주소 바꾸기' }))

    expect((await screen.findByRole('alert')).textContent).toBe('주소를 바꾸지 못했습니다.')
  })

  it('로그인해 있어도 다시 읽기가 실패하면 바뀐 사실만 보인다', async () => {
    auth.user = { email: 'old@odolog.com' }
    vi.mocked(confirmEmailChange).mockResolvedValue(undefined)
    vi.mocked(fetchMe).mockRejectedValue(new TypeError('Failed to fetch'))
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: '주소 바꾸기' }))

    await waitFor(() => expect(fetchMe).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
