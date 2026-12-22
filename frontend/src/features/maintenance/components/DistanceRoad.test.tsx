import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DistanceRoad } from '@/features/maintenance/components/DistanceRoad'
import type { NextServiceResponse } from '@/features/maintenance/api/types'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/maintenance/api/endpoints', () => ({ fetchNextServices: vi.fn() }))
const { fetchNextServices } = await import('@/features/maintenance/api/endpoints')

const next = (over: Partial<NextServiceResponse>): NextServiceResponse => ({
  type: 'ENGINE_OIL', lastServiceOdometer: 40000, nextServiceOdometer: 45000, lastServiceDate: '2026-01-01', nextServiceDate: null,
  overdue: false, dueSoon: false, intervalKm: 5000, intervalMonths: 6, customized: false, customIntervalKm: null, customIntervalMonths: null,
  defaultIntervalKm: 5000, defaultIntervalMonths: 6, estimatedServiceDate: null, customTypeId: null, customTypeName: null,
  remainingKm: 3000, remainingDays: 90, ...over,
})

describe('DistanceRoad', () => {
  beforeEach(() => {
    vi.mocked(fetchNextServices).mockReset()
  })
  afterEach(cleanup)

  it('여유 있으면 거리만, 지났으면 지난 양을 깃발에', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([
      next({}),
      next({ type: 'TIRE', overdue: true, remainingKm: -1200, remainingDays: 30 }),
    ])
    renderWithProviders(<DistanceRoad vehicleId="VEH000000001" odometer={42000} />)
    expect(await screen.findByText('3,000km 남음')).toBeDefined()
    expect(screen.getByText('1,200km 지남')).toBeDefined()
    expect(screen.getByRole('heading', { name: '앞으로 5,000km' })).toBeDefined()
  })

  it('기록이 없으면 길만 두고 무엇을 하면 되는지 말함', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([])
    renderWithProviders(<DistanceRoad vehicleId="VEH000000001" odometer={42000} />)
    expect(await screen.findByText(/정비를 적으면/)).toBeDefined()
  })
})
