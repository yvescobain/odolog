import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EmailForm } from '@/features/account/components/EmailForm'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/account/api/endpoints', () => ({ requestEmailChange: vi.fn() }))
const { requestEmailChange } = await import('@/features/account/api/endpoints')

function submit(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('새 이메일 주소'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('현재 비밀번호'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: '확인 링크 보내기' }))
}

describe('EmailForm', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(requestEmailChange).mockReset()
  })

  it('보내면 보낸 주소를 알리고 두 칸을 비운다 — 주소는 링크를 열어야 바뀐다', async () => {
    vi.mocked(requestEmailChange).mockResolvedValue(undefined)
    renderWithProviders(<EmailForm />)
    submit('new@odolog.com', 'password1')

    expect(await screen.findByText(/new@odolog\.com 주소로 보냈습니다/)).toBeTruthy()
    expect(requestEmailChange).toHaveBeenCalledWith({ newEmail: 'new@odolog.com', currentPassword: 'password1' })
    expect((screen.getByLabelText('새 이메일 주소') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('현재 비밀번호') as HTMLInputElement).value).toBe('')
  })

  it('지금 주소와 같으면 SAME_EMAIL 문구', async () => {
    vi.mocked(requestEmailChange).mockRejectedValue(new ApiError(400, '같음', { code: 'SAME_EMAIL' }))
    renderWithProviders(<EmailForm />)
    submit('me@odolog.com', 'password1')

    expect((await screen.findByRole('alert')).textContent).toBe('지금 쓰는 이메일 주소와 같습니다.')
  })

  it('요청이 많으면 몇 분 뒤인지까지', async () => {
    vi.mocked(requestEmailChange).mockRejectedValue(
      new ApiError(429, '많음', { code: 'TOO_MANY_EMAIL_CHANGE_REQUESTS', retryAfterMinutes: 7 }),
    )
    renderWithProviders(<EmailForm />)
    submit('new@odolog.com', 'password1')

    expect((await screen.findByRole('alert')).textContent).toContain('7')
  })

  it('연결이 안 되면 기본 문구', async () => {
    vi.mocked(requestEmailChange).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<EmailForm />)
    submit('new@odolog.com', 'password1')

    expect((await screen.findByRole('alert')).textContent).toBe('확인 링크를 보내지 못했습니다.')
  })
})
