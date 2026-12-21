import { cleanup, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { UpcomingServices } from '@/features/summary/components/UpcomingServices'
import { UpcomingRenewals } from '@/features/summary/components/UpcomingRenewals'
import type { HomeData, UpcomingService } from '@/features/summary/api/types'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

function item(overrides: Partial<UpcomingService>): UpcomingService {
  return {
    vehicleId: 'V1',
    vehicleName: '기아 카니발',
    type: 'ENGINE_OIL',
    overdue: false,
    dueSoon: false,
    remainingKm: 2300,
    remainingDays: 95,
    nextOdometer: 50000,
    nextDate: '2027-03-20',
    estimatedDate: null,
    estimatedDays: null,
    customTypeName: null,
    ...overrides,
  }
}

function home(upcoming: UpcomingService[], upcomingTotal = upcoming.length): HomeData {
  return {
    vehicleCount: 1, totalOdometer: 0, recordCount: 0, currency: 'KRW', otherCurrencyRecordCount: 0,
    totalCost: 0, maintenanceCost: 0, fuelCost: 0, expenseCost: 0, monthly: [], byType: [], byExpenseCategory: [], recent: [],
    vehicles: [{
      id: 'V1', plateNumber: '12가3456', manufacturer: '기아', modelName: '카니발', color: null, odometer: 47700,
      maintenanceCount: 1, lastServiceDate: null, averageEfficiency: null, overdueServiceCount: 0, dueSoonServiceCount: 0,
      powertrain: 'COMBUSTION', averageElectricEfficiency: null, ownerNickname: null,
    }],
    upcoming,
    upcomingTotal,
    renewals: [],
    renewalTotal: 0,
  }
}

function render(data: HomeData) {
  renderWithProviders(<MemoryRouter><UpcomingServices data={data} /></MemoryRouter>)
}

describe('UpcomingServices', () => {
  afterEach(cleanup)

  it('남은 주행거리와 기간을 함께, 지난 것은 지난 기준만 말한다', () => {
    render(home([
      item({ type: 'BRAKE_PAD', overdue: true, remainingKm: 1200, remainingDays: -40 }),
      item({ dueSoon: true, remainingKm: 500, remainingDays: 10 }),
      item({ type: 'WIPER', remainingKm: null, remainingDays: 200, nextOdometer: null }),
    ]))

    expect(screen.getByText('6주 지남')).toBeTruthy()
    expect(screen.getByText('500km 또는 10일 남음')).toBeTruthy()
    expect(screen.getByText('7개월 남음')).toBeTruthy()
    // 행을 누르면 그 차량으로
    expect(screen.getAllByRole('link')[0].getAttribute('href')).toBe('/vehicles/V1')
  })

  it('주행거리 기준의 예상 날을 다음 시점 옆에 붙인다', () => {
    render(home([
      item({ type: 'TIMING_BELT', remainingKm: 2000, remainingDays: null, nextOdometer: 49700, nextDate: null,
        estimatedDate: '2026-11-10', estimatedDays: 40 }),
    ]))

    expect(screen.getByText(/다음 49,700km · 예상 2026\. 11\. 10\./)).toBeTruthy()
    // 오른쪽 남은 양은 판정 기준(거리)만
    expect(screen.getByText('2,000km 남음')).toBeTruthy()
  })

  it('다섯 건 밖의 수를 밝히고, 비었으면 정비를 적으러 가는 길을 준다', () => {
    render(home([item({})], 7))
    expect(screen.getByText('그 밖의 6건은 차량 화면의 다음 정비 시점에 있습니다.')).toBeTruthy()
    cleanup()

    render(home([]))
    expect(screen.getByText('정비 적으러 가기')).toBeTruthy()
  })

  it('만든 종류는 그 이름으로 보인다', () => {
    renderWithProviders(
      <MemoryRouter>
        <UpcomingServices data={home([item({ type: 'OTHER', customTypeName: '블랙박스 점검', remainingKm: null })])} />
      </MemoryRouter>,
    )
    expect(screen.getByText('블랙박스 점검')).toBeTruthy()
    expect(screen.queryByText('기타')).toBeNull()
  })

  it('일정은 남은 날과 지남을 말하고, 없으면 카드를 그리지 않는다', () => {
    const data = home([])
    data.renewals = [
      { vehicleId: 'V1', vehicleName: '기아 카니발', renewalId: 'N1', kind: 'INSPECTION', name: null,
        dueDate: '2026-09-30', repeatMonths: 24, overdue: true, dueSoon: false, remainingDays: -2 },
      { vehicleId: 'V1', vehicleName: '기아 카니발', renewalId: 'N2', kind: 'OTHER', name: '리스 만기',
        dueDate: '2026-10-02', repeatMonths: null, overdue: false, dueSoon: true, remainingDays: 0 },
    ]
    data.renewalTotal = 3
    renderWithProviders(<MemoryRouter><UpcomingRenewals data={data} /></MemoryRouter>)

    expect(screen.getByText('정기검사')).toBeTruthy()
    expect(screen.getByText('2일 지남')).toBeTruthy()
    expect(screen.getByText('리스 만기')).toBeTruthy()
    expect(screen.getByText('오늘 마감')).toBeTruthy()
    expect(screen.getByText('그 밖의 1건은 각 차량 화면에 있습니다.')).toBeTruthy()
    cleanup()

    renderWithProviders(<MemoryRouter><UpcomingRenewals data={home([])} /></MemoryRouter>)
    expect(screen.queryByText('다가오는 일정')).toBeNull()
  })
})

describe('UpcomingServices 세부', () => {
  afterEach(cleanup)

  it('지난 양이 0 이면 오늘이 교환 시점, 거리와 날짜가 다 지났으면 둘 다', () => {
    render(home([
      item({ overdue: true, remainingKm: 0, remainingDays: 0 }),
      item({ type: 'TIRE', overdue: true, remainingKm: -300, remainingDays: -14 }),
      item({ type: 'WIPER', overdue: true, remainingKm: null, remainingDays: null }),
    ]))

    expect(screen.getAllByText('오늘이 교환 시점')).toHaveLength(2)
    expect(screen.getByText('300km · 2주 지남')).toBeTruthy()
  })

  it('정비 기록이 없는 차는 목록 아래에 버튼으로 모은다', () => {
    const data = home([item({})])
    data.vehicles.push({
      ...data.vehicles[0],
      id: 'V2',
      plateNumber: '34나5678',
      manufacturer: '현대',
      modelName: '아반떼',
      maintenanceCount: 0,
    })
    render(data)

    expect(screen.getByText(/정비 기록이 아직 없는 차 1대/)).toBeTruthy()
    // 버튼 모양의 링크
    const link = screen.getByText('34나5678').closest('a')!
    expect(link.getAttribute('href')).toBe('/vehicles/V2')
    expect(link.textContent).toContain('현대 아반떼')
  })
})
