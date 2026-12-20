import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { VehicleShareResponse } from '@/features/shares/api/types'
import { ShareCard } from '@/features/shares/components/ShareCard'
import { ApiError } from '@/shared/api/client'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/shares/api/endpoints', () => ({
  fetchShares: vi.fn(),
  inviteToShare: vi.fn(),
  cancelInvitation: vi.fn(),
  removeMember: vi.fn(),
}))
const { fetchShares, inviteToShare, cancelInvitation, removeMember } = await import('@/features/shares/api/endpoints')

const member = { id: 'M1', nickname: '동생', email: 'sib@odolog.com' }
const invitation = { id: 'I1', email: 'mom@odolog.com', expiresAt: '2026-12-27T09:00:00' }

function shares(partial: Partial<VehicleShareResponse> = {}): VehicleShareResponse {
  return { members: [], invitations: [], limit: 10, ...partial }
}

function invite(email: string) {
  fireEvent.change(screen.getByLabelText('초대할 이메일'), { target: { value: email } })
  fireEvent.click(screen.getByRole('button', { name: '초대 보내기' }))
}

describe('ShareCard', () => {
  afterEach(cleanup)
  beforeEach(() => {
    for (const fn of [fetchShares, inviteToShare, cancelInvitation, removeMember]) vi.mocked(fn).mockReset()
  })

  it('함께 쓰는 사람과 수락을 기다리는 초대를 만료일과 함께 보여 준다', async () => {
    vi.mocked(fetchShares).mockResolvedValue(shares({ members: [member], invitations: [invitation] }))
    renderWithProviders(<ShareCard vehicleId="V1" />)

    expect(await screen.findByText('동생')).toBeTruthy()
    expect(screen.getByText('sib@odolog.com')).toBeTruthy()
    expect(screen.getByText('mom@odolog.com')).toBeTruthy()
    expect(screen.getByText(/수락 기다림 · 2026\. 12\. 27\.까지/)).toBeTruthy()
  })

  it('빈 주소면 보내기 버튼이 잠겨 있다', async () => {
    vi.mocked(fetchShares).mockResolvedValue(shares())
    renderWithProviders(<ShareCard vehicleId="V1" />)
    await screen.findByLabelText('초대할 이메일')

    fireEvent.change(screen.getByLabelText('초대할 이메일'), { target: { value: '   ' } })
    expect((screen.getByRole('button', { name: '초대 보내기' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('초대는 앞뒤 공백을 지워 보내고, 보낸 주소를 알린 뒤 목록을 다시 읽는다', async () => {
    vi.mocked(fetchShares).mockResolvedValue(shares())
    vi.mocked(inviteToShare).mockResolvedValue(undefined)
    renderWithProviders(<ShareCard vehicleId="V1" />)
    await screen.findByLabelText('초대할 이메일')

    invite('  mom@odolog.com ')

    expect(await screen.findByText(/mom@odolog\.com 로 초대 링크를 보냈습니다/)).toBeTruthy()
    expect(inviteToShare).toHaveBeenCalledWith('V1', 'mom@odolog.com')
    expect((screen.getByLabelText('초대할 이메일') as HTMLInputElement).value).toBe('')
    await waitFor(() => expect(fetchShares).toHaveBeenCalledTimes(2))
  })

  it('초대 실패는 그 코드의 문구, 입력은 남긴다', async () => {
    vi.mocked(fetchShares).mockResolvedValue(shares())
    vi.mocked(inviteToShare).mockRejectedValue(new ApiError(409, '자기', { code: 'SHARE_SELF' }))
    renderWithProviders(<ShareCard vehicleId="V1" />)
    await screen.findByLabelText('초대할 이메일')

    invite('me@odolog.com')

    expect((await screen.findByRole('alert')).textContent).toBe('자기 차는 자신에게 공유할 수 없습니다.')
    expect((screen.getByLabelText('초대할 이메일') as HTMLInputElement).value).toBe('me@odolog.com')
  })

  it('사람과 초대가 상한에 닿으면 초대 칸 대신 안내', async () => {
    vi.mocked(fetchShares).mockResolvedValue(shares({ members: [member], invitations: [invitation], limit: 2 }))
    renderWithProviders(<ShareCard vehicleId="V1" />)

    expect(await screen.findByText(/2명까지 함께 씁니다/)).toBeTruthy()
    expect(screen.queryByLabelText('초대할 이메일')).toBeNull()
  })

  it('내보내기는 확인을 받고 그 사람을 지운다', async () => {
    vi.mocked(fetchShares).mockResolvedValue(shares({ members: [member] }))
    vi.mocked(removeMember).mockResolvedValue(undefined)
    renderWithProviders(<ShareCard vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '동생 내보내기' }))
    await answerDialog('내보내기')

    await waitFor(() => expect(removeMember).toHaveBeenCalledWith('V1', 'M1'))
  })

  it('확인 창에서 취소하면 아무것도 하지 않는다', async () => {
    vi.mocked(fetchShares).mockResolvedValue(shares({ invitations: [invitation] }))
    renderWithProviders(<ShareCard vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: 'mom@odolog.com 초대 취소' }))
    await answerDialog('취소')

    expect(cancelInvitation).not.toHaveBeenCalled()
  })

  it('초대 취소가 실패해도 목록을 다시 읽고 실패를 알린다 — 이미 수락됐을 수 있어서', async () => {
    vi.mocked(fetchShares).mockResolvedValue(shares({ invitations: [invitation] }))
    vi.mocked(cancelInvitation).mockRejectedValue(new ApiError(404, '없음', { code: 'SHARE_NOT_FOUND' }))
    renderWithProviders(<ShareCard vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: 'mom@odolog.com 초대 취소' }))
    await answerDialog('초대 취소')

    expect(await screen.findByRole('alert')).toBeTruthy()
    await waitFor(() => expect(fetchShares).toHaveBeenCalledTimes(2))
  })

  it('목록을 못 받으면 오류 문구', async () => {
    vi.mocked(fetchShares).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<ShareCard vehicleId="V1" />)

    expect((await screen.findByRole('alert')).textContent).toBe('공유 상태를 불러오지 못했습니다.')
  })
})
