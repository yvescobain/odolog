import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FuelSection } from '@/features/fuel/components/FuelSection'
import type { FuelRecordResponse } from '@/features/fuel/api/types'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/fuel/api/endpoints', () => ({
  fetchFuelRecords: vi.fn(),
  deleteFuelRecord: vi.fn(),
  registerFuelRecord: vi.fn(),
  updateFuelRecord: vi.fn(),
}))

const { fetchFuelRecords } = await import('@/features/fuel/api/endpoints')

function record(id: string, odometer: number, memo: string): FuelRecordResponse {
  return {
    id,
    fueledAt: '2026-09-01',
    odometer,
    energy: 'FUEL',
    liters: 30,
    kwh: null,
    totalCost: 50000,
    currency: 'KRW',
    memo,
    resetPoint: false,
    fullTank: true,
    litersUse: 'CLOSING',
    efficiencyGap: null,
    pricePerLiter: 1667,
    distance: 500,
    efficiency: 16.67,
    efficiencySuspicious: false,
    missingRecordSuspected: false,
    dateBeforePrevious: false,
  }
}

describe('FuelSection', () => {
  // vitest globals 가 꺼져 있어 자동 정리가 없음
  afterEach(cleanup)

  beforeEach(() => {
    // 날짜 칸이 matchMedia 로 휠·네이티브를 고름. jsdom 에 없음
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    vi.mocked(fetchFuelRecords).mockReset().mockResolvedValue({
      items: [record('fuelAAAAAAAA', 46000, '첫 번째 메모'), record('fuelBBBBBBBB', 45500, '두 번째 메모')],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    })
  })

  it('폼을 연 채 다른 행의 수정을 누르면 그 행의 값으로 바뀐다', async () => {
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    fireEvent.click(within(rows[0]).getByRole('button', { name: /수정$/ }))
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('첫 번째 메모')

    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '고치던 중' } })
    fireEvent.click(within(rows[1]).getByRole('button', { name: /수정$/ }))

    // 이전 입력이 남으면 다른 기록을 덮어씀
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('두 번째 메모')
  })

  it('덜 채운 주유 행은 서버가 알린 구간대로 안내한다', async () => {
    const partial = { fullTank: false, distance: null, efficiency: null }
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        { ...record('fuelAAAAAAAA', 46000, '다음에 합산'), ...partial, litersUse: 'NEXT' },
        // 출발 주행거리에서 더 넣은 양. 어느 구간에도 안 들어감
        { ...record('fuelBBBBBBBB', 45500, '출발 전'), ...partial, litersUse: 'NONE' },
      ],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    expect(rows[0].textContent).toContain('다음 가득 주유의 연비에 합산')
    expect(rows[1].textContent).not.toContain('다음 가득 주유의 연비에 합산')
    expect(rows[1].textContent).toContain('연비 계산 안 됨')
  })

  it('덜 채운 주유가 연비 기준점이면 그 행에 기준점이라고 밝힌다', async () => {
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        record('fuelAAAAAAAA', 46000, '가득'),
        {
          ...record('fuelBBBBBBBB', 45500, '초기화한 주유'),
          fullTank: false,
          resetPoint: true,
          distance: null,
          efficiency: null,
          litersUse: 'NONE',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    // 덜 채움 문구만 보이면 어디서 초기화했는지 목록에서 사라짐
    expect(rows[1].textContent).toContain('연비 기준점')
    expect(rows[1].textContent).toContain('다음 가득 주유부터 계산')
  })

  it('연비가 빠진 이유가 주유량을 모르는 것이면 앞 주유 탓으로 말하지 않는다', async () => {
    const gap = { distance: 500, efficiency: null }
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        { ...record('fuelAAAAAAAA', 46000, '양 모름'), ...gap, efficiencyGap: 'LITERS_UNKNOWN' },
        { ...record('fuelBBBBBBBB', 45500, '앞이 덜 채움'), ...gap, efficiencyGap: 'START_NOT_FULL' },
      ],
      page: 0,
      size: 10,
      totalElements: 3,
      totalPages: 1,
      hasNext: true,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    expect(rows[0].textContent).toContain('구간에 주유량을 모르는 기록이 있어')
    expect(rows[0].textContent).not.toContain('앞 주유를 가득 채웠는지 몰라')
    expect(rows[1].textContent).toContain('앞 주유를 가득 채웠는지 몰라')
  })

  it('직전 기록과 주행거리가 같아도 서버가 알린 연비 누락 이유를 보여 준다', async () => {
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        { ...record('fuelAAAAAAAA', 46000, '같은 주행거리'), distance: null, efficiency: null, efficiencyGap: 'LITERS_UNKNOWN' },
        record('fuelBBBBBBBB', 46000, '앞'),
      ],
      page: 0,
      size: 10,
      totalElements: 3,
      totalPages: 1,
      hasNext: true,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    expect(rows[0].textContent).toContain('구간에 주유량을 모르는 기록이 있어')
    expect(rows[0].textContent).not.toContain('직전 기록과 같은 주행거리')
  })

  it('플러그인은 주유·충전이 섞여도 에너지마다 첫 기록을 기준 기록으로 밝힌다', async () => {
    const first = { distance: null, efficiency: null, litersUse: 'NONE' as const, pricePerLiter: null }
    const charge = { energy: 'ELECTRIC' as const, liters: null, kwh: 8.5 }
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        { ...record('fuelAAAAAAAA', 20900, '두 번째 주유'), litersUse: 'CLOSING' },
        { ...record('fuelBBBBBBBB', 20500, '첫 충전'), ...first, ...charge },
        { ...record('fuelCCCCCCCC', 20300, '첫 주유'), ...first },
      ],
      page: 0,
      size: 10,
      totalElements: 3,
      totalPages: 1,
      hasNext: false,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="PLUG_IN_HYBRID" currentOdometer={20900} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    expect(rows[1].textContent).toContain('기준 기록')
    expect(rows[1].textContent).not.toContain('같은 주행거리')
    expect(rows[2].textContent).toContain('기준 기록')
  })
})
