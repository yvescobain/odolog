import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { HomeData, UpcomingService, VehicleLine } from '@/features/summary/api/types'
import { GarageCompanion } from '@/features/summary/components/GarageCompanion'
import { readNewMaintenance } from '@/shared/lib/newMaintenance'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/shared/ui/companion', () => ({ Companion: ({ mood }: { mood: string }) => <i data-testid="mood">{mood}</i> }))

const service = (over: Partial<UpcomingService>): UpcomingService => ({
  vehicleId: 'V1', vehicleName: '기아 카니발', type: 'ENGINE_OIL', overdue: false, dueSoon: false,
  remainingKm: null, remainingDays: null, nextOdometer: null, nextDate: null, estimatedDate: null, estimatedDays: null,
  customTypeName: null, ...over,
})
const OVERDUE = service({ overdue: true, remainingKm: -3441 })
const SOON = service({ type: 'TIRE', dueSoon: true, remainingKm: 300 })

const home = (line: Partial<VehicleLine>, recordCount = 3, upcoming: UpcomingService[] = [], extra: Partial<VehicleLine>[] = []) =>
  ({
    recordCount,
    upcoming,
    vehicles: [line, ...extra].map((one, index) => ({ id: `V${index + 1}`, maintenanceCount: 1, overdueServiceCount: 0, dueSoonServiceCount: 0, ...one })),
  }) as HomeData

/** 누른 버튼이 어디로 무엇을 들고 가는지 */
function Arrived() {
  const { pathname, search, state } = useLocation()
  return <p data-testid="arrived">{`${pathname}${search} ${JSON.stringify(readNewMaintenance(state))}`}</p>
}
function open(data: HomeData) {
  return renderWithProviders(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<GarageCompanion data={data} />} />
        <Route path="*" element={<Arrived />} />
      </Routes>
    </MemoryRouter>,
  )
}
const mood = () => screen.getByTestId('mood').textContent

describe('GarageCompanion', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it.each([
    [home({}), 'asleep', '급한 정비가 없습니다.', null],
    // 여유 있는 것은 꺼내지 않음
    [home({}, 3, [service({ remainingKm: 9000 })]), 'asleep', '급한 정비가 없습니다.', null],
    [home({ dueSoonServiceCount: 1 }, 3, [SOON]), 'awake', '타이어, 곧 할 때입니다.', '300km 남음'],
    [home({ dueSoonServiceCount: 1, overdueServiceCount: 1 }, 3, [OVERDUE, SOON]), 'awake', '엔진오일, 할 때가 지났습니다.', '3,441km 지남 · 그 밖에 1건'],
    // 두 대 이상이면 어느 차인지
    [home({ overdueServiceCount: 1 }, 3, [OVERDUE], [{}]), 'awake', '엔진오일, 할 때가 지났습니다.', '기아 카니발 · 3,441km 지남'],
  ])('가장 급한 것 하나를 꺼냄 %#', (data, expected, text, detail) => {
    open(data)
    expect(mood()).toBe(expected)
    expect(screen.getByText(text)).toBeDefined()
    if (detail === null) expect(screen.queryByRole('button')).toBeNull()
    else expect(screen.getByText(detail)).toBeDefined()
  })

  it('기록 버튼은 그 차로, 종류를 들고. 이름은 주소에 싣지 않는다', () => {
    open(home({ overdueServiceCount: 1 }, 3, [OVERDUE]))
    fireEvent.click(screen.getByText('엔진오일 기록하기'))
    expect(screen.getByTestId('arrived').textContent).toBe('/vehicles/V1 {"type":"ENGINE_OIL","customTypeName":null}')
    cleanup()

    open(home({ overdueServiceCount: 1 }, 3, [{ ...OVERDUE, type: 'OTHER', customTypeName: '블랙박스 점검' }]))
    fireEvent.click(screen.getByText('블랙박스 점검 기록하기'))
    expect(screen.getByTestId('arrived').textContent).toBe('/vehicles/V1 {"type":"OTHER","customTypeName":"블랙박스 점검"}')
  })

  it('적은 정비가 없으면 첫 기록을 권한다. 여러 대면 어느 차인지 몰라 버튼 없이', () => {
    open(home({ maintenanceCount: 0 }))
    expect(mood()).toBe('awake')
    expect(screen.getByText('정비를 하나 적으면 다음 시점을 지켜봅니다.')).toBeDefined()
    fireEvent.click(screen.getByText('정비 기록하기'))
    expect(screen.getByTestId('arrived').textContent).toBe('/vehicles/V1 {"type":"","customTypeName":null}')
    cleanup()

    open(home({ maintenanceCount: 0 }, 0, [], [{ maintenanceCount: 0 }]))
    expect(screen.queryByText('정비 기록하기')).toBeNull()
  })

  it('기록을 적고 돌아오면 잠깐 기뻐하고 제자리로, 그대로거나 줄었으면 아님', () => {
    const client = new QueryClient()
    const visit = (recordCount: number) =>
      renderWithProviders(
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <GarageCompanion data={home({}, recordCount)} />
          </MemoryRouter>
        </QueryClientProvider>,
      )

    const first = visit(3)
    expect(mood()).toBe('asleep')
    first.unmount()

    const second = visit(4)
    expect(mood()).toBe('happy')
    expect(screen.getByText('기록했습니다.')).toBeDefined()
    act(() => vi.advanceTimersByTime(4_000))
    expect(mood()).toBe('asleep')
    second.unmount()

    visit(2)
    expect(mood()).toBe('asleep')
  })
})
