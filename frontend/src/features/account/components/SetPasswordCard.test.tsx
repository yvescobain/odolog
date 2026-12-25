import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SetPasswordCard } from '@/features/account/components/SetPasswordCard'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/auth/api/endpoints', () => ({ requestPasswordReset: vi.fn() }))
const { requestPasswordReset } = await import('@/features/auth/api/endpoints')

describe('SetPasswordCard', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(requestPasswordReset).mockReset()
  })

  it('내 주소로 링크를 보내고 어디로 갔는지 알린다', async () => {
    vi.mocked(requestPasswordReset).mockResolvedValue(undefined)
    renderWithProviders(<SetPasswordCard email="me@odolog.com" />)
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 정하는 링크 받기' }))

    expect(await screen.findByText(/me@odolog\.com 주소로 보냈습니다/)).toBeTruthy()
    expect(requestPasswordReset).toHaveBeenCalledWith({ email: 'me@odolog.com' })
  })

  it('못 보내면 이유를', async () => {
    vi.mocked(requestPasswordReset).mockRejectedValue(new ApiError(500, 'x', {}))
    renderWithProviders(<SetPasswordCard email="me@odolog.com" />)
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 정하는 링크 받기' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})
