import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { ProfileForm } from '@/features/account/components/ProfileForm'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/account/api/endpoints', () => ({ updateProfile: vi.fn() }))
const auth = { replaceUser: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))
const { updateProfile } = await import('@/features/account/api/endpoints')

const me = { email: 'me@odolog.com', nickname: '나' } as UserResponse

describe('ProfileForm', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(updateProfile).mockReset()
    auth.replaceUser.mockReset()
  })

  it('이메일은 보여 주기만 한다', () => {
    renderWithProviders(<ProfileForm user={me} />)
    const email = screen.getByLabelText('이메일') as HTMLInputElement
    expect(email.value).toBe('me@odolog.com')
    expect(email.disabled).toBe(true)
  })

  it('그대로 저장하면 보내지 않고 변경 없음', async () => {
    renderWithProviders(<ProfileForm user={me} />)
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    expect(await screen.findByText('변경된 내용이 없습니다.')).toBeTruthy()
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('저장하면 서버가 정리한 닉네임으로 칸과 헤더를 바꾼다', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ...me, nickname: '새 이름' })
    renderWithProviders(<ProfileForm user={me} />)
    fireEvent.change(screen.getByLabelText('닉네임'), { target: { value: '  새 이름  ' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    expect(await screen.findByText('저장했습니다.')).toBeTruthy()
    expect(updateProfile).toHaveBeenCalledWith({ nickname: '  새 이름  ' })
    expect(auth.replaceUser).toHaveBeenCalledWith({ ...me, nickname: '새 이름' })
    expect((screen.getByLabelText('닉네임') as HTMLInputElement).value).toBe('새 이름')
  })

  it('고치기 시작하면 지난 저장 안내를 지운다', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ...me, nickname: '새 이름' })
    renderWithProviders(<ProfileForm user={me} />)
    fireEvent.change(screen.getByLabelText('닉네임'), { target: { value: '새 이름' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByText('저장했습니다.')

    fireEvent.change(screen.getByLabelText('닉네임'), { target: { value: '새 이름2' } })
    expect(screen.queryByText('저장했습니다.')).toBeNull()
  })

  it('보이지 않는 글자만 남은 닉네임은 서버가 400 — 칸 이름을 넣어 알린다', async () => {
    vi.mocked(updateProfile).mockRejectedValue(
      new ApiError(400, '빈 값', { code: 'VALIDATION_FAILED', field: 'nickname' }),
    )
    renderWithProviders(<ProfileForm user={me} />)
    fireEvent.change(screen.getByLabelText('닉네임'), { target: { value: '\u3164' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    expect((await screen.findByRole('alert')).textContent).toBe('닉네임 값을 확인해 주세요.')
    expect(auth.replaceUser).not.toHaveBeenCalled()
  })
})
