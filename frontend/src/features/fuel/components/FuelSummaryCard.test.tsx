import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { FuelSummaryResponse } from '@/features/fuel/api/types'
import { FuelSummaryCard } from '@/features/fuel/components/FuelSummaryCard'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/fuel/api/endpoints', () => ({ fetchFuelSummary: vi.fn(), updateFuelRecord: vi.fn() }))
const { fetchFuelSummary, updateFuelRecord } = await import('@/features/fuel/api/endpoints')

function summary(partial: Partial<FuelSummaryResponse> = {}): FuelSummaryResponse {
  return {
    recordCount: 3,
    totalCost: 150000,
    currency: 'KRW',
    otherCurrencyRecordCount: 0,
    totalLiters: 120,
    totalDistance: 1500,
    averageEfficiency: 12.5,
    latestRecordId: 'FUEL00000003',
    resetPointId: null,
    longSegmentCount: 0,
    excludedSegmentCount: 0,
    trend: [],
    electric: {
      recordCount: 0,
      totalKwh: null,
      averageEfficiency: null,
      latestRecordId: null,
      resetPointId: null,
      longSegmentCount: 0,
      excludedSegmentCount: 0,
      trend: [],
    },
    ...partial,
  }
}

describe('FuelSummaryCard', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(fetchFuelSummary).mockReset()
    vi.mocked(updateFuelRecord).mockReset()
  })

  it('연료차는 연비 카드 하나, 전기차는 전비 카드 하나, 플러그인은 둘', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(summary())
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    expect(await screen.findByText('연비')).toBeTruthy()
    expect(screen.queryByText('전비')).toBeNull()
    cleanup()

    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="ELECTRIC" />)
    expect(await screen.findByText('전비')).toBeTruthy()
    expect(screen.queryByText('연비')).toBeNull()
    cleanup()

    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="PLUG_IN_HYBRID" />)
    expect(await screen.findByText('연비')).toBeTruthy()
    expect(screen.getByText('전비')).toBeTruthy()
  })

  it('플러그인은 합계 칸(기록·주행)을 첫 카드에만 — 두 번 보이지 않게', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(summary())
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="PLUG_IN_HYBRID" />)
    await screen.findByText('전비')
    await waitFor(() => expect(document.querySelectorAll('dl')).toHaveLength(1))
    expect([...document.querySelectorAll('dt')].filter((dt) => dt.textContent === '주행')).toHaveLength(1)
    expect(screen.getByText('충전량')).toBeTruthy()
  })

  it('평균이 없으면 이유를 말한다 — 기록 하나면 기준점, 초기화 뒤면 그 안내', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(summary({ recordCount: 1, averageEfficiency: null }))
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    expect(await screen.findByText(/첫 주유 기록은 기준점이 됩니다/)).toBeTruthy()
    cleanup()

    vi.mocked(fetchFuelSummary).mockResolvedValue(summary({ averageEfficiency: null, resetPointId: 'FUEL00000003' }))
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    expect(await screen.findByText(/연비를 초기화했습니다/)).toBeTruthy()
  })

  it('뺀 구간·빠진 기록·다른 통화 기록은 그 수를 밝힌다', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(
      summary({ excludedSegmentCount: 2, longSegmentCount: 1, otherCurrencyRecordCount: 4 }),
    )
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    expect(await screen.findByText(/계산할 수 없는 구간 2곳/)).toBeTruthy()
    expect(screen.getByText(/빠진 것으로 보이는 구간 1곳/)).toBeTruthy()
    expect(screen.getByText(/KRW 가 아닌 기록 4건/)).toBeTruthy()
  })

  it('초기화는 확인을 받고 마지막 기록을 기준점으로, 주유 캐시를 다시 읽는다', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(summary())
    vi.mocked(updateFuelRecord).mockResolvedValue({} as never)
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)

    fireEvent.click(await screen.findByRole('button', { name: '연비 초기화' }))
    await answerDialog('연비 초기화')

    await waitFor(() => expect(updateFuelRecord).toHaveBeenCalledWith('V1', 'FUEL00000003', { resetPoint: true }))
    await waitFor(() => expect(fetchFuelSummary).toHaveBeenCalledTimes(2))
  })

  it('확인 창에서 취소하면 보내지 않는다', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(summary())
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    fireEvent.click(await screen.findByRole('button', { name: '연비 초기화' }))
    await answerDialog('취소')
    expect(updateFuelRecord).not.toHaveBeenCalled()
  })

  it('기준점이 있으면 해제 버튼 — 묻지 않고 그 기록의 기준점을 끈다', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(summary({ resetPointId: 'FUEL00000002' }))
    vi.mocked(updateFuelRecord).mockResolvedValue({} as never)
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)

    fireEvent.click(await screen.findByRole('button', { name: '초기화 해제' }))
    await waitFor(() => expect(updateFuelRecord).toHaveBeenCalledWith('V1', 'FUEL00000002', { resetPoint: false }))
  })

  it('기록이 하나뿐이라 평균이 없으면 초기화 버튼이 없다', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(summary({ recordCount: 1, averageEfficiency: null }))
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    expect(await screen.findByText(/첫 주유 기록은 기준점이 됩니다/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: '연비 초기화' })).toBeNull()
  })

  it('기록이 없으면 초기화 버튼이 없다', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(summary({ recordCount: 0, latestRecordId: null, averageEfficiency: null }))
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    await screen.findByText('연비')
    await waitFor(() => expect(screen.queryByRole('button', { name: '연비 초기화' })).toBeNull())
  })

  it('초기화 실패는 알린다', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(summary({ resetPointId: 'FUEL00000002' }))
    vi.mocked(updateFuelRecord).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)

    fireEvent.click(await screen.findByRole('button', { name: '초기화 해제' }))
    expect((await screen.findByRole('alert')).textContent).toBe('연비 초기화에 실패했습니다.')
  })

  it('구간이 둘 이상이면 추이와 값 목록, 하나면 그리지 않는다', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(
      summary({ trend: [{ fueledAt: '2026-05-01', efficiency: 12 }, { fueledAt: '2026-06-01', efficiency: 13 }] }),
    )
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    expect(await screen.findByText('최근 2회 구간 연비')).toBeTruthy()
    cleanup()

    vi.mocked(fetchFuelSummary).mockResolvedValue(summary({ trend: [{ fueledAt: '2026-05-01', efficiency: 12 }] }))
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    await screen.findByText('연비')
    expect(screen.queryByText(/구간 연비$/)).toBeNull()
  })

  it('숫자가 작을수록 좋은 단위면 축 설명에 그 말을 덧붙인다', async () => {
    vi.mocked(fetchFuelSummary).mockResolvedValue(
      summary({ trend: [{ fueledAt: '2026-05-01', efficiency: 12 }, { fueledAt: '2026-06-01', efficiency: 13 }] }),
    )
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />, { unitSystem: 'L_PER_100KM' })
    expect(await screen.findByText(/숫자가 작을수록 연비가 좋습니다/)).toBeTruthy()
  })

  it('못 받으면 오류 문구', async () => {
    vi.mocked(fetchFuelSummary).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<FuelSummaryCard vehicleId="V1" powertrain="COMBUSTION" />)
    expect((await screen.findByRole('alert')).textContent).toBe('주유 요약을 불러오지 못했습니다.')
  })
})
