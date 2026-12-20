import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PasswordForm } from '@/features/account/components/PasswordForm'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/account/api/endpoints', () => ({ changePassword: vi.fn() }))
const { changePassword } = await import('@/features/account/api/endpoints')

function fill(current: string, next: string, confirm: string) {
  fireEvent.change(screen.getByLabelText('현재 비밀번호'), { target: { value: current } })
  fireEvent.change(screen.getByLabelText('새 비밀번호'), { target: { value: next } })
  fireEvent.change(screen.getByLabelText('새 비밀번호 확인'), { target: { value: confirm } })
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 변경' }))
}

describe('PasswordForm', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(changePassword).mockReset()
  })

  it('확인 칸이 다르면 보내지 않고 알린다', async () => {
    renderWithProviders(<PasswordForm />)
    fill('oldpassword', 'newpassword1', 'newpassword2')

    expect((await screen.findByRole('alert')).textContent).toBe('새 비밀번호가 서로 다릅니다.')
    expect(changePassword).not.toHaveBeenCalled()
  })

  it('확인 칸은 보내지 않고, 성공하면 세 칸을 비우고 알린다', async () => {
    vi.mocked(changePassword).mockResolvedValue(undefined)
    renderWithProviders(<PasswordForm />)
    fill('oldpassword', 'newpassword1', 'newpassword1')

    expect(await screen.findByText('비밀번호를 변경했습니다.')).toBeTruthy()
    expect(changePassword).toHaveBeenCalledWith({ currentPassword: 'oldpassword', newPassword: 'newpassword1' })
    for (const label of ['현재 비밀번호', '새 비밀번호', '새 비밀번호 확인']) {
      expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe('')
    }
  })

  it('다시 적기 시작하면 성공 안내를 지운다 — 지금 값의 이야기가 아니라서', async () => {
    vi.mocked(changePassword).mockResolvedValue(undefined)
    renderWithProviders(<PasswordForm />)
    fill('oldpassword', 'newpassword1', 'newpassword1')
    await screen.findByText('비밀번호를 변경했습니다.')

    fireEvent.change(screen.getByLabelText('새 비밀번호'), { target: { value: 'x' } })
    expect(screen.queryByText('비밀번호를 변경했습니다.')).toBeNull()
  })

  it('현재 비밀번호가 틀리면 그 코드의 문구, 입력은 남긴다', async () => {
    vi.mocked(changePassword).mockRejectedValue(new ApiError(401, '틀림', { code: 'WRONG_PASSWORD' }))
    renderWithProviders(<PasswordForm />)
    fill('wrongpassword', 'newpassword1', 'newpassword1')

    expect((await screen.findByRole('alert')).textContent).toBe('현재 비밀번호가 올바르지 않습니다.')
    expect((screen.getByLabelText('새 비밀번호') as HTMLInputElement).value).toBe('newpassword1')
  })

  it('같은 비밀번호면 SAME_PASSWORD 문구', async () => {
    vi.mocked(changePassword).mockRejectedValue(new ApiError(400, '같음', { code: 'SAME_PASSWORD' }))
    renderWithProviders(<PasswordForm />)
    fill('samepassword', 'samepassword', 'samepassword')

    expect((await screen.findByRole('alert')).textContent).toBe('새 비밀번호가 현재 비밀번호와 같습니다.')
  })

  it('72바이트를 넘긴 한글 비밀번호는 도움말이 바이트 수로 알린다', () => {
    renderWithProviders(<PasswordForm />)
    fireEvent.change(screen.getByLabelText('새 비밀번호'), { target: { value: '가'.repeat(25) } })
    expect(screen.getByText(/75바이트/)).toBeTruthy()
  })
})
