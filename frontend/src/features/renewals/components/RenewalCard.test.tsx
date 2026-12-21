import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RenewalResponse } from '@/features/renewals/api/types'
import { RenewalCard } from '@/features/renewals/components/RenewalCard'
import { ApiError } from '@/shared/api/client'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/renewals/api/endpoints', () => ({
  fetchRenewals: vi.fn(),
  completeRenewal: vi.fn(),
  deleteRenewal: vi.fn(),
  registerRenewal: vi.fn(),
  updateRenewal: vi.fn(),
}))
const { fetchRenewals, completeRenewal, deleteRenewal } = await import('@/features/renewals/api/endpoints')

function renewal(partial: Partial<RenewalResponse> = {}): RenewalResponse {
  return {
    id: 'REN000000001',
    kind: 'INSURANCE',
    name: null,
    dueDate: '2027-03-01',
    repeatMonths: 12,
    overdue: false,
    dueSoon: false,
    remainingDays: 71,
    ...partial,
  }
}

describe('RenewalCard', () => {
  afterEach(cleanup)
  beforeEach(() => {
    for (const fn of [fetchRenewals, completeRenewal, deleteRenewal]) vi.mocked(fn).mockReset()
  })

  it('비었으면 안내 문구', async () => {
    vi.mocked(fetchRenewals).mockResolvedValue([])
    renderWithProviders(<RenewalCard vehicleId="V1" />)
    expect(await screen.findByText(/아직 적은 일정이 없습니다/)).toBeTruthy()
  })

  it('행마다 이름·마감일·반복, 지남·곧 배지는 서버 판정대로', async () => {
    vi.mocked(fetchRenewals).mockResolvedValue([
      renewal({ overdue: true, remainingDays: -3 }),
      renewal({ id: 'REN000000002', kind: 'OTHER', name: '리스 만기', repeatMonths: null, dueSoon: true, remainingDays: 10 }),
    ])
    renderWithProviders(<RenewalCard vehicleId="V1" />)

    expect(await screen.findByText('보험 만기')).toBeTruthy()
    expect(screen.getByText('리스 만기')).toBeTruthy()
    expect(screen.getByText('지남')).toBeTruthy()
    expect(screen.getByText('곧')).toBeTruthy()
    expect(screen.getByText(/마감 2027\. 3\. 1\. · 12개월마다/)).toBeTruthy()
    expect(screen.getByText(/· 한 번/)).toBeTruthy()
  })

  it('반복하는 일의 했음은 묻지 않고, 본 마감일을 함께 보낸다', async () => {
    vi.mocked(fetchRenewals).mockResolvedValue([renewal()])
    vi.mocked(completeRenewal).mockResolvedValue(undefined)
    renderWithProviders(<RenewalCard vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '보험 만기 했음' }))

    await waitFor(() => expect(completeRenewal).toHaveBeenCalledWith('V1', 'REN000000001', '2027-03-01'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(fetchRenewals).toHaveBeenCalledTimes(2))
  })

  it('한 번뿐인 일은 사라진다고 묻고, 취소하면 보내지 않는다', async () => {
    vi.mocked(fetchRenewals).mockResolvedValue([renewal({ repeatMonths: null })])
    renderWithProviders(<RenewalCard vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '보험 만기 했음' }))
    await answerDialog('취소')
    expect(completeRenewal).not.toHaveBeenCalled()

    vi.mocked(completeRenewal).mockResolvedValue(undefined)
    fireEvent.click(screen.getByRole('button', { name: '보험 만기 했음' }))
    await answerDialog('했음')
    await waitFor(() => expect(completeRenewal).toHaveBeenCalled())
  })

  it('다른 곳에서 먼저 넘겼으면(409) 알리고 지금 마감일을 다시 읽는다', async () => {
    vi.mocked(fetchRenewals).mockResolvedValue([renewal()])
    vi.mocked(completeRenewal).mockRejectedValue(new ApiError(409, '바뀜', { code: 'CONCURRENT_UPDATE' }))
    renderWithProviders(<RenewalCard vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '보험 만기 했음' }))

    expect((await screen.findByRole('alert')).textContent).toBe('다른 곳에서 먼저 바뀌었습니다. 새로고침 후 다시 시도해 주세요.')
    await waitFor(() => expect(fetchRenewals).toHaveBeenCalledTimes(2))
    expect((screen.getByRole('button', { name: '보험 만기 했음' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('지우기는 확인을 받고, 열려 있던 그 행의 수정 폼을 닫는다', async () => {
    vi.mocked(fetchRenewals).mockResolvedValue([renewal()])
    vi.mocked(deleteRenewal).mockResolvedValue(undefined)
    renderWithProviders(<RenewalCard vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '보험 만기 수정' }))
    expect(screen.getByLabelText('마감일')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '보험 만기 삭제' }))
    await answerDialog('삭제')

    await waitFor(() => expect(deleteRenewal).toHaveBeenCalledWith('V1', 'REN000000001'))
    await waitFor(() => expect(screen.queryByLabelText('마감일')).toBeNull())
  })

  it('추가 버튼은 폼이 열린 동안 숨는다', async () => {
    vi.mocked(fetchRenewals).mockResolvedValue([])
    renderWithProviders(<RenewalCard vehicleId="V1" />)
    fireEvent.click(await screen.findByRole('button', { name: '일정 추가' }))
    expect(screen.queryByRole('button', { name: '일정 추가' })).toBeNull()
  })

  it('목록을 못 받으면 오류 문구', async () => {
    vi.mocked(fetchRenewals).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<RenewalCard vehicleId="V1" />)
    expect((await screen.findByRole('alert')).textContent).toBe('일정을 불러오지 못했습니다.')
  })
})

describe('RenewalCard 세부', () => {
  afterEach(cleanup)
  beforeEach(() => {
    for (const fn of [fetchRenewals, completeRenewal, deleteRenewal]) vi.mocked(fn).mockReset()
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('지우기를 취소하면 보내지 않는다', async () => {
    vi.mocked(fetchRenewals).mockResolvedValue([renewal()])
    renderWithProviders(<RenewalCard vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '보험 만기 삭제' }))
    await answerDialog('취소')

    expect(deleteRenewal).not.toHaveBeenCalled()
  })

  it('수정 폼을 저장하면 닫고 다시 읽는다, 취소하면 그냥 닫는다', async () => {
    const { updateRenewal } = await import('@/features/renewals/api/endpoints')
    vi.mocked(updateRenewal).mockResolvedValue(renewal())
    vi.mocked(fetchRenewals).mockResolvedValue([renewal()])
    renderWithProviders(<RenewalCard vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '보험 만기 수정' }))
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.queryByLabelText('마감일')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '보험 만기 수정' }))
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(screen.queryByLabelText('마감일')).toBeNull())
    await waitFor(() => expect(fetchRenewals).toHaveBeenCalledTimes(2))
  })
})
