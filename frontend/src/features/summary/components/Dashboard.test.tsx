import { cleanup, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { HomeData, RecentActivity, VehicleLine } from '@/features/summary/api/types'
import { Dashboard } from '@/features/summary/components/Dashboard'
import { createFormatter } from '@/shared/lib/format'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'
import { ko } from '@/shared/i18n/messages/ko'
import { CompanionLookContext } from '@/shared/ui/companion-look'

// 캔버스 그림이라 jsdom 에서 못 그림
vi.mock('@/shared/ui/companion', () => ({ Companion: () => null }))

const f = createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' })

function line(partial: Partial<VehicleLine> = {}): VehicleLine {
  return {
    id: 'VEH000000001', plateNumber: '12가3456', manufacturer: '기아', modelName: '카니발', color: null, odometer: 47700,
    maintenanceCount: 2, lastServiceDate: '2026-11-01', averageEfficiency: 10.4, overdueServiceCount: 0, dueSoonServiceCount: 0,
    powertrain: 'COMBUSTION', averageElectricEfficiency: null, ownerNickname: null,
    ...partial,
  }
}

function activity(partial: Partial<RecentActivity> = {}): RecentActivity {
  return {
    kind: 'FUEL', recordId: 'R1', date: '2026-12-01', vehicleId: 'VEH000000001', vehicleName: '기아 카니발',
    cost: 80000, currency: 'KRW', type: null, liters: 50, energy: 'FUEL', kwh: null, category: null, customTypeName: null,
    ...partial,
  }
}

function home(partial: Partial<HomeData> = {}): HomeData {
  return {
    vehicleCount: 1, totalOdometer: 47700, recordCount: 5, currency: 'KRW', otherCurrencyRecordCount: 0,
    totalCost: 500000, maintenanceCost: 300000, fuelCost: 200000, expenseCost: 0,
    monthly: [], byType: [], byExpenseCategory: [], recent: [], vehicles: [line()],
    upcoming: [], upcomingTotal: 0, renewals: [], renewalTotal: 0,
    ...partial,
  }
}

function renderDashboard(data: HomeData) {
  renderWithProviders(
    <MemoryRouter>
      <Dashboard data={data} nickname="수인" />
    </MemoryRouter>,
  )
}

const hrefs = () => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'))

describe('Dashboard', () => {
  afterEach(cleanup)

  it('닉네임 머리말과 등록 버튼, 한 대면 그 차로 가는 기록하기', () => {
    renderDashboard(home())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('수인님의 차고')
    expect(screen.getByText('기록하러 가기').closest('a')?.getAttribute('href')).toBe('/vehicles/VEH000000001')
    expect(hrefs()).toContain('/vehicles/new')
  })

  it('여러 대면 내 차량 목록으로', () => {
    renderDashboard(home({ vehicleCount: 2, vehicles: [line(), line({ id: 'VEH000000002' })] }))
    expect(screen.getByText('내 차량').closest('a')?.getAttribute('href')).toBe('/vehicles')
  })

  it('네 칸 통계 — 유지비 내역은 정비·주유, 지출이 있을 때만 기타까지', () => {
    renderDashboard(home())
    const tiles = document.querySelector('dl') as HTMLElement
    expect(within(tiles).getByText('47,700')).toBeTruthy()
    expect(within(tiles).getByText(/^정비 .* · 주유 [^·]*$/)).toBeTruthy()
    cleanup()

    renderDashboard(home({ expenseCost: 100000 }))
    expect(within(document.querySelector('dl') as HTMLElement).getByText(/ · 기타 /)).toBeTruthy()
  })

  it('전기차만 있으면 유지비 내역의 말이 충전', () => {
    renderDashboard(home({ vehicles: [line({ powertrain: 'ELECTRIC', averageEfficiency: null, averageElectricEfficiency: 6.1 })] }))
    expect(within(document.querySelector('dl') as HTMLElement).getByText(/ · 충전 /)).toBeTruthy()
  })

  it('화면 설명은 캐릭터를 숨겼을 때만. 보이면 캐릭터의 한마디가 대신하고, 전기차만 있으면 충전으로', () => {
    const data = home({ vehicles: [line({ powertrain: 'ELECTRIC', averageEfficiency: null, averageElectricEfficiency: 6.1 })] })
    const description = '차량과 정비·충전 기록, 들어간 유지비를 한눈에 봅니다.'
    renderDashboard(data)
    expect(screen.queryByText(description)).toBeNull()
    cleanup()
    renderWithProviders(
      <CompanionLookContext value={{ shape: 'NONE', color: 'AUTO' }}>
        <MemoryRouter>
          <Dashboard data={data} nickname="오도" />
        </MemoryRouter>
      </CompanionLookContext>,
    )
    expect(screen.getByText(description)).toBeTruthy()
  })

  it('전기차만 있으면 카드 설명도 주유가 아니라 충전', () => {
    renderDashboard(home({ vehicles: [line({ powertrain: 'ELECTRIC', averageEfficiency: null, averageElectricEfficiency: 6.1 })] }))
    expect(screen.getByText('달마다 들어간 정비비·충전비·기타 지출의 합입니다.')).toBeTruthy()
    expect(screen.getByText('전체 기간 합계입니다. 충전비는 포함하지 않습니다.')).toBeTruthy()
    expect(screen.queryByText(/유류비/)).toBeNull()
  })

  it('다른 통화 기록은 합계에서 뺐다고 밝힌다', () => {
    renderDashboard(home({ otherCurrencyRecordCount: 3 }))
    expect(screen.getByText(/3건/)).toBeTruthy()
  })

  it('차량별 행 — 번호판·공유한 사람·정비 수·연비·전비·마지막 정비, 배지', () => {
    renderDashboard(home({
      vehicles: [
        line({ overdueServiceCount: 1, ownerNickname: '엄마' }),
        line({ id: 'VEH000000002', powertrain: 'PLUG_IN_HYBRID', averageElectricEfficiency: 6.1, lastServiceDate: null, dueSoonServiceCount: 2 }),
      ],
      vehicleCount: 2,
    }))
    expect(screen.getByText('정비 1건 지남')).toBeTruthy()
    expect(screen.getByText('정비 2건 곧')).toBeTruthy()
    expect(screen.getByText('엄마 님이 공유함')).toBeTruthy()
    expect(screen.getAllByText(f.efficiency(10.4, 1))).toHaveLength(2)
    expect(screen.getByText(f.electricEfficiency(6.1, 1))).toBeTruthy()
    expect(screen.getByText('정비 이력 없음')).toBeTruthy()
    expect(screen.getByText(`마지막 정비 ${f.date('2026-11-01')}`)).toBeTruthy()
    expect(hrefs()).toContain('/vehicles/VEH000000002')
  })

  it('최근 활동 — 정비는 종류, 지출은 분류, 주유는 양, 충전은 kWh, 금액 없음은 글자로', () => {
    renderDashboard(home({
      recent: [
        activity({ kind: 'MAINTENANCE', recordId: 'M1', type: 'ENGINE_OIL', liters: null, energy: null }),
        activity({ kind: 'EXPENSE', recordId: 'E1', category: 'PARKING', liters: null, energy: null, cost: null }),
        activity({ recordId: 'F1' }),
        activity({ recordId: 'C1', energy: 'ELECTRIC', liters: null, kwh: 40 }),
        activity({ kind: 'MAINTENANCE', recordId: 'M2', type: 'OTHER', customTypeName: '블랙박스 점검', liters: null, energy: null }),
      ],
    }))
    expect(screen.getByText('엔진오일')).toBeTruthy()
    expect(screen.getByText('주차')).toBeTruthy()
    expect(screen.getByText('금액 미입력')).toBeTruthy()
    expect(screen.getByText(`· ${f.volume(50)}`, { exact: false })).toBeTruthy()
    expect(screen.getByText(`· ${f.energy(40)}`, { exact: false })).toBeTruthy()
    expect(screen.getByText('블랙박스 점검')).toBeTruthy()
  })

  it('최근 활동이 없으면 안내, 지출이 없으면 지출 카드째 숨김', () => {
    renderDashboard(home())
    expect(screen.getByText('아직 등록된 기록이 없습니다.')).toBeTruthy()
    expect(screen.queryByText(ko.home.byExpenseCategory.title)).toBeNull()
    cleanup()
    renderDashboard(home({ byExpenseCategory: [{ category: 'PARKING', cost: 5000, count: 1 }] as HomeData['byExpenseCategory'] }))
    expect(screen.getByText(ko.home.byExpenseCategory.title)).toBeTruthy()
  })
})
