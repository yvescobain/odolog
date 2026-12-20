import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MemberNotice } from '@/features/shares/components/MemberNotice'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/shares/api/endpoints', () => ({ leaveShare: vi.fn() }))
const { leaveShare } = await import('@/features/shares/api/endpoints')

describe('MemberNotice', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(leaveShare).mockReset()
  })

  it('누가 공유한 차인지 알린다', () => {
    renderWithProviders(<MemberNotice vehicleId="V1" ownerNickname="엄마" onLeft={() => {}} />)
    expect(screen.getByText(/엄마 님이 공유한 차입니다/)).toBeTruthy()
  })

  it('확인을 받고 그만두면 떠난 뒤의 처리를 부른다', async () => {
    vi.mocked(leaveShare).mockResolvedValue(undefined)
    const onLeft = vi.fn()
    renderWithProviders(<MemberNotice vehicleId="V1" ownerNickname="엄마" onLeft={onLeft} />)

    fireEvent.click(screen.getByRole('button', { name: '공유 그만두기' }))
    await answerDialog('공유 그만두기')

    await waitFor(() => expect(onLeft).toHaveBeenCalled())
    expect(leaveShare).toHaveBeenCalledWith('V1')
  })

  it('취소하면 보내지 않는다', async () => {
    renderWithProviders(<MemberNotice vehicleId="V1" ownerNickname="엄마" onLeft={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: '공유 그만두기' }))
    await answerDialog('취소')

    expect(leaveShare).not.toHaveBeenCalled()
  })

  it('실패하면 알리고 버튼을 다시 누를 수 있다', async () => {
    vi.mocked(leaveShare).mockRejectedValue(new TypeError('Failed to fetch'))
    const onLeft = vi.fn()
    renderWithProviders(<MemberNotice vehicleId="V1" ownerNickname="엄마" onLeft={onLeft} />)

    fireEvent.click(screen.getByRole('button', { name: '공유 그만두기' }))
    await answerDialog('공유 그만두기')

    expect((await screen.findByRole('alert')).textContent).toBe('공유를 그만두지 못했습니다.')
    expect((screen.getByRole('button', { name: '공유 그만두기' }) as HTMLButtonElement).disabled).toBe(false)
    expect(onLeft).not.toHaveBeenCalled()
  })
})
