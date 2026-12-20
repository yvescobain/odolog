import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AcceptInvitationPage } from '@/features/shares/AcceptInvitationPage'
import type { InvitationPreviewResponse } from '@/features/shares/api/types'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/shares/api/endpoints', () => ({ previewInvitation: vi.fn(), acceptInvitation: vi.fn() }))
const { previewInvitation, acceptInvitation } = await import('@/features/shares/api/endpoints')

const preview: InvitationPreviewResponse = {
  manufacturer: '현대',
  modelName: '아반떼',
  plateNumber: '12가3456',
  ownerNickname: '엄마',
  mine: false,
  alreadyMember: false,
}

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname + location.search}</p>
}

function renderAt(path: string) {
  return renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/vehicle-invitations/accept" element={<><AcceptInvitationPage /><Where /></>} />
        <Route path="/vehicles/:id" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AcceptInvitationPage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(previewInvitation).mockReset()
    vi.mocked(acceptInvitation).mockReset()
  })

  it('토큰이 없으면 묻지 않고 링크가 잘못됐다고', () => {
    renderAt('/vehicle-invitations/accept')
    expect(screen.getByRole('alert').textContent).toBe('공유 초대 링크가 만료되었거나 이미 사용되었습니다.')
    expect(previewInvitation).not.toHaveBeenCalled()
  })

  it('어느 차인지 보여 주고 주소창에서 토큰을 지운다 — 열기만으로는 수락하지 않는다', async () => {
    vi.mocked(previewInvitation).mockResolvedValue(preview)
    renderAt('/vehicle-invitations/accept?token=abc')

    expect(await screen.findByText('현대 아반떼')).toBeTruthy()
    expect(screen.getByText('12가3456')).toBeTruthy()
    expect(screen.getByText(/엄마 님이 이 차의 기록을/)).toBeTruthy()
    expect(previewInvitation).toHaveBeenCalledWith('abc')
    expect(acceptInvitation).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/vehicle-invitations/accept'))
  })

  it('수락하면 그 차로 가고 차량 캐시를 버린다', async () => {
    vi.mocked(previewInvitation).mockResolvedValue(preview)
    vi.mocked(acceptInvitation).mockResolvedValue({ id: 'VEH000000001' })
    const { queryClient } = renderAt('/vehicle-invitations/accept?token=abc')
    queryClient.setQueryData(['vehicles', 'old'], 'stale')

    fireEvent.click(await screen.findByRole('button', { name: '수락하기' }))

    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/vehicles/VEH000000001'))
    expect(acceptInvitation).toHaveBeenCalledWith('abc')
    expect(queryClient.getQueryData(['vehicles', 'old'])).toBeUndefined()
  })

  it('내 차의 링크면 수락 버튼 없이 안내', async () => {
    vi.mocked(previewInvitation).mockResolvedValue({ ...preview, mine: true })
    renderAt('/vehicle-invitations/accept?token=abc')

    expect(await screen.findByText(/내 차의 초대 링크입니다/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: '수락하기' })).toBeNull()
  })

  it('이미 함께 쓰는 차면 알리되 수락은 할 수 있다', async () => {
    vi.mocked(previewInvitation).mockResolvedValue({ ...preview, alreadyMember: true })
    renderAt('/vehicle-invitations/accept?token=abc')

    expect(await screen.findByText(/이미 함께 쓰는 차입니다/)).toBeTruthy()
    expect(screen.getByRole('button', { name: '수락하기' })).toBeTruthy()
  })

  it('미리보기에서 링크가 만료됐다고 하면 잘못된 링크 안내', async () => {
    vi.mocked(previewInvitation).mockRejectedValue(new ApiError(404, '만료', { code: 'SHARE_LINK_INVALID' }))
    renderAt('/vehicle-invitations/accept?token=abc')

    expect(await screen.findByText('차 주인에게 새 초대를 보내 달라고 하세요.')).toBeTruthy()
  })

  it('보는 사이 링크가 쓰였으면 수락에서도 잘못된 링크 안내로', async () => {
    vi.mocked(previewInvitation).mockResolvedValue(preview)
    vi.mocked(acceptInvitation).mockRejectedValue(new ApiError(404, '만료', { code: 'SHARE_LINK_INVALID' }))
    renderAt('/vehicle-invitations/accept?token=abc')

    fireEvent.click(await screen.findByRole('button', { name: '수락하기' }))
    expect(await screen.findByText('차 주인에게 새 초대를 보내 달라고 하세요.')).toBeTruthy()
  })

  it('자리가 다 찼으면 그 코드의 문구, 버튼은 다시 눌린다', async () => {
    vi.mocked(previewInvitation).mockResolvedValue(preview)
    vi.mocked(acceptInvitation).mockRejectedValue(new ApiError(409, '가득', { code: 'SHARE_MEMBER_LIMIT' }))
    renderAt('/vehicle-invitations/accept?token=abc')

    fireEvent.click(await screen.findByRole('button', { name: '수락하기' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('차 한 대는 10명까지 함께 쓸 수 있습니다.')
    expect((screen.getByRole('button', { name: '수락하기' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('연결 실패로 미리보기를 못 받으면 불러오지 못했다고', async () => {
    vi.mocked(previewInvitation).mockRejectedValue(new TypeError('Failed to fetch'))
    renderAt('/vehicle-invitations/accept?token=abc')

    expect((await screen.findByRole('alert')).textContent).toBe('초대를 불러오지 못했습니다.')
  })
})
