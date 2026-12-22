import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { CompanionForm } from '@/features/account/components/CompanionForm'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/account/api/endpoints', () => ({ updateProfile: vi.fn() }))
vi.mock('@/shared/ui/companion', () => ({ Companion: () => null }))
const auth = { replaceUser: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))
const { updateProfile } = await import('@/features/account/api/endpoints')

const me = { email: 'me@odolog.com', nickname: '나', companionShape: 'DROP', companionColor: 'AUTO' } as UserResponse
const save = () => screen.getByRole<HTMLButtonElement>('button', { name: '저장' })

describe('CompanionForm', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(updateProfile).mockReset()
    auth.replaceUser.mockReset()
  })

  it('바꾼 것이 있어야 저장되고, 둘을 함께 보낸다', async () => {
    const updated = { ...me, companionShape: 'CAT', companionColor: 'ORANGE' }
    vi.mocked(updateProfile).mockResolvedValue(updated)
    renderWithProviders(<CompanionForm user={me} />)
    expect(save().disabled).toBe(true)

    fireEvent.click(screen.getByLabelText('고양이'))
    fireEvent.click(screen.getByLabelText('주황'))
    fireEvent.click(save())
    await waitFor(() => expect(auth.replaceUser).toHaveBeenCalledWith(updated))
    expect(updateProfile).toHaveBeenCalledWith({ companionShape: 'CAT', companionColor: 'ORANGE' })
  })

  it('숨기면 색 고르기가 사라지고, 고른 색은 잃지 않는다', () => {
    renderWithProviders(<CompanionForm user={{ ...me, companionColor: 'RED' }} />)
    fireEvent.click(screen.getByLabelText('숨기기'))
    expect(screen.queryByLabelText('빨강')).toBeNull()
    fireEvent.click(screen.getByLabelText('별'))
    expect(screen.getByLabelText<HTMLInputElement>('빨강').checked).toBe(true)
  })
})
