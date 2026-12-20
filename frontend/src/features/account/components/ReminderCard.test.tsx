import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { ReminderCard } from '@/features/account/components/ReminderCard'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/account/api/endpoints', () => ({ updateProfile: vi.fn() }))
const auth = { replaceUser: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))
const { updateProfile } = await import('@/features/account/api/endpoints')

const me = { email: 'me@odolog.com', nickname: '나', reminderEmail: false } as UserResponse

describe('ReminderCard', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(updateProfile).mockReset()
    auth.replaceUser.mockReset()
  })

  it('꺼져 있으면 보내지 않는다고, 켜져 있으면 받는 주소를', () => {
    renderWithProviders(<ReminderCard user={me} />)
    expect(screen.getByText('지금은 보내지 않습니다.')).toBeTruthy()
    cleanup()
    renderWithProviders(<ReminderCard user={{ ...me, reminderEmail: true }} />)
    expect(screen.getByText(/me@odolog\.com 로 보냅니다/)).toBeTruthy()
  })

  it('누르는 즉시 그 값으로 보이고 저장한다 — 저장 버튼 없음', async () => {
    let finish: (user: UserResponse) => void = () => {}
    vi.mocked(updateProfile).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    renderWithProviders(<ReminderCard user={me} />)

    const box = screen.getByLabelText('정비·일정 알림 메일 받기') as HTMLInputElement
    fireEvent.click(box)
    expect(box.checked).toBe(true)
    expect(box.disabled).toBe(true)
    expect(updateProfile).toHaveBeenCalledWith({ reminderEmail: true })

    finish({ ...me, reminderEmail: true })
    await waitFor(() => expect(auth.replaceUser).toHaveBeenCalledWith({ ...me, reminderEmail: true }))
  })

  it('실패하면 저장된 값으로 돌아가고 알린다', async () => {
    vi.mocked(updateProfile).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<ReminderCard user={me} />)

    fireEvent.click(screen.getByLabelText('정비·일정 알림 메일 받기'))

    expect((await screen.findByRole('alert')).textContent).toBe('알림 설정을 저장하지 못했습니다.')
    expect((screen.getByLabelText('정비·일정 알림 메일 받기') as HTMLInputElement).checked).toBe(false)
    expect(auth.replaceUser).not.toHaveBeenCalled()
  })
})
