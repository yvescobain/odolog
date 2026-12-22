import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { HomeData, VehicleLine } from '@/features/summary/api/types'
import { GarageCompanion } from '@/features/summary/components/GarageCompanion'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/shared/ui/companion', () => ({ Companion: ({ mood }: { mood: string }) => <i data-testid="mood">{mood}</i> }))

const home = (line: Partial<VehicleLine>, recordCount = 3) =>
  ({ recordCount, vehicles: [{ maintenanceCount: 1, overdueServiceCount: 0, dueSoonServiceCount: 0, ...line }] }) as HomeData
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
    [{}, 'asleep', '급한 정비가 없습니다.'],
    [{ dueSoonServiceCount: 2 }, 'awake', '곧 할 정비가 2건 있습니다.'],
    [{ dueSoonServiceCount: 2, overdueServiceCount: 1 }, 'awake', '지난 정비가 1건 있습니다.'],
    // 적은 적이 없으면 급한 것이 없는 게 아니라 모르는 것
    [{ maintenanceCount: 0 }, 'awake', '정비를 하나 적으면 다음 시점을 지켜봅니다.'],
  ])('%o 이면 %s', (line, expected, text) => {
    renderWithProviders(<GarageCompanion data={home(line)} />)
    expect(mood()).toBe(expected)
    expect(screen.getByText(text)).toBeDefined()
  })

  it('기록을 적고 돌아오면 잠깐 기뻐하고 제자리로, 그대로거나 줄었으면 아님', () => {
    const client = new QueryClient()
    const open = (recordCount: number) =>
      renderWithProviders(
        <QueryClientProvider client={client}>
          <GarageCompanion data={home({}, recordCount)} />
        </QueryClientProvider>,
      )

    const first = open(3)
    expect(mood()).toBe('asleep')
    first.unmount()

    const second = open(4)
    expect(mood()).toBe('happy')
    expect(screen.getByText('기록했습니다.')).toBeDefined()
    act(() => vi.advanceTimersByTime(4_000))
    expect(mood()).toBe('asleep')
    second.unmount()

    open(2)
    expect(mood()).toBe('asleep')
  })
})
