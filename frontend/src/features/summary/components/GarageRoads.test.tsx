import { cleanup, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import type { RoadServiceResponse, VehicleLine } from '@/features/summary/api/types'
import { GarageRoads } from '@/features/summary/components/GarageRoads'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

const oil: RoadServiceResponse = {
  type: 'ENGINE_OIL', customTypeName: null, overdue: false, dueSoon: false, remainingKm: 3000, remainingDays: 90,
}

function car(modelName: string, partial: Partial<VehicleLine> = {}): VehicleLine {
  return {
    id: modelName, plateNumber: '12가3456', manufacturer: '기아', modelName, color: null, odometer: 47700,
    maintenanceCount: 1, lastServiceDate: '2026-11-01', averageEfficiency: null, overdueServiceCount: 0, dueSoonServiceCount: 0,
    powertrain: 'COMBUSTION', averageElectricEfficiency: null, ownerNickname: null, nextServices: [oil], ...partial,
  }
}

const show = (vehicles: VehicleLine[]) =>
  renderWithProviders(
    <MemoryRouter>
      <GarageRoads vehicles={vehicles} />
    </MemoryRouter>,
  )
const links = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'))

describe('GarageRoads', () => {
  afterEach(cleanup)

  it('지남 → 곧 → 나머지 순으로 셋까지, 넘는 수는 밝힘', () => {
    show([car('a'), car('b'), car('soon', { dueSoonServiceCount: 1 }), car('late', { overdueServiceCount: 1 })])
    expect(links()).toEqual(['/vehicles/late', '/vehicles/soon', '/vehicles/a'])
    expect(screen.getByText(/다른 차 1대/)).toBeDefined()
    expect(screen.getAllByText('12가3456')).toHaveLength(3)
  })

  it('정비를 안 적은 차와 옛 서버의 응답은 그리지 않음', () => {
    show([car('a', { nextServices: [] }), car('b', { nextServices: undefined })])
    expect(links()).toEqual([])
  })
})
