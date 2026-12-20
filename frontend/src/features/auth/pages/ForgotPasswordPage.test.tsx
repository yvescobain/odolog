import { cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/auth/api/endpoints', () => ({ requestPasswordReset: vi.fn() }))
const { requestPasswordReset } = await import('@/features/auth/api/endpoints')

function renderPage() {
  renderWithProviders(
    <MemoryRouter>
      <ForgotPasswordPage />
    </MemoryRouter>,
  )
}

function submit(email: string) {
  fireEvent.change(screen.getByLabelText('이메일'), { target: { value: email } })
  fireEvent.click(screen.getByRole('button', { name: '재설정 링크 받기' }))
}

describe('ForgotPasswordPage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(requestPasswordReset).mockReset()
  })

  it('열면 이메일 칸에 포커스', () => {
    renderPage()
    expect(document.activeElement).toBe(screen.getByLabelText('이메일'))
  })

  it('보내면 가입 여부를 말하지 않는 안내만, 폼은 사라진다', async () => {
    vi.mocked(requestPasswordReset).mockResolvedValue(undefined)
    renderPage()
    submit('who@odolog.com')

    expect(await screen.findByText('가입된 주소라면 재설정 링크를 보냈습니다. 메일함을 확인해 주세요.')).toBeTruthy()
    expect(requestPasswordReset).toHaveBeenCalledWith({ email: 'who@odolog.com' })
    expect(screen.queryByLabelText('이메일')).toBeNull()
  })

  it('요청이 많으면 그 코드의 문구, 폼은 남는다', async () => {
    vi.mocked(requestPasswordReset).mockRejectedValue(
      new ApiError(429, '많음', { code: 'TOO_MANY_RESET_REQUESTS', retryAfterMinutes: 3 }),
    )
    renderPage()
    submit('who@odolog.com')

    expect((await screen.findByRole('alert')).textContent).toContain('3')
    expect(screen.getByLabelText('이메일')).toBeTruthy()
  })
})
