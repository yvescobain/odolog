import { cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { UnsubscribePage } from '@/features/auth/pages/UnsubscribePage'
import { fetchMe, unsubscribeReminder } from '@/features/auth/api/endpoints'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

const auth = { user: null as { reminderEmail: boolean } | null, replaceUser: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({
  useAuth: () => auth,
}))

vi.mock('@/features/auth/api/endpoints', () => ({
  unsubscribeReminder: vi.fn(),
  fetchMe: vi.fn(),
}))

function renderPage(entry = '/reminders/unsubscribe?token=token123') {
  renderWithProviders(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/reminders/unsubscribe" element={<UnsubscribePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('UnsubscribePage — 알림 메일의 수신 거부 링크', () => {
  afterEach(cleanup)

  beforeEach(() => {
    auth.user = null
    auth.replaceUser.mockReset()
    vi.mocked(unsubscribeReminder).mockReset().mockResolvedValue(undefined)
    vi.mocked(fetchMe).mockReset()
  })

  it('열기만 해서는 끄지 않고, 버튼을 누르면 링크의 토큰으로 끈다', async () => {
    renderPage()
    expect(unsubscribeReminder).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '알림 메일 끄기' }))

    expect(await screen.findByText('알림 메일을 껐습니다.')).toBeTruthy()
    expect(unsubscribeReminder).toHaveBeenCalledWith('token123')
    expect(fetchMe).not.toHaveBeenCalled()
  })

  it('로그인해 알림을 켜 둔 상태면 사용자 정보를 다시 읽어 내 정보의 체크도 끈다', async () => {
    auth.user = { reminderEmail: true }
    const updated = { reminderEmail: false }
    vi.mocked(fetchMe).mockResolvedValue(updated as never)
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: '알림 메일 끄기' }))

    expect(await screen.findByText('내 정보로')).toBeTruthy()
    expect(auth.replaceUser).toHaveBeenCalledWith(updated)
  })

  it('토큰 없이 들어오면 버튼 없이 안내만', () => {
    renderPage('/reminders/unsubscribe')

    expect(screen.getByText('링크가 올바르지 않습니다.')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('UnsubscribePage 세부', () => {
  afterEach(cleanup)

  beforeEach(() => {
    auth.user = null
    auth.replaceUser.mockReset()
    vi.mocked(unsubscribeReminder).mockReset()
    vi.mocked(fetchMe).mockReset()
  })

  it('끄지 못하면 버튼을 남기고 다시 시도하라고', async () => {
    vi.mocked(unsubscribeReminder).mockRejectedValue(new TypeError('Failed to fetch'))
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: '알림 메일 끄기' }))

    expect((await screen.findByRole('alert')).textContent).toBe('알림 메일을 끄지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
    expect(screen.getByRole('button', { name: '알림 메일 끄기' })).toHaveProperty('disabled', false)
  })

  it('로그인해 있어도 이미 꺼 둔 계정이면 다시 읽지 않는다', async () => {
    auth.user = { reminderEmail: false }
    vi.mocked(unsubscribeReminder).mockResolvedValue(undefined)
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: '알림 메일 끄기' }))

    expect(await screen.findByText('알림 메일을 껐습니다.')).toBeTruthy()
    expect(fetchMe).not.toHaveBeenCalled()
  })
})
