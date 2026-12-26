import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GettingStartedCard } from '@/features/vehicles/components/GettingStartedCard'
import type { VehicleResponse } from '@/features/vehicles/api/types'
import type { FuelSummaryResponse } from '@/features/fuel/api/types'
import { queryKeys } from '@/shared/api/queryKeys'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/maintenance/api/endpoints', () => ({
  fetchRecords: vi.fn(),
  registerRecord: vi.fn(),
}))
vi.mock('@/features/fuel/api/endpoints', () => ({
  fetchFuelSummary: vi.fn(),
}))

const { fetchRecords, registerRecord } = await import('@/features/maintenance/api/endpoints')
const { fetchFuelSummary } = await import('@/features/fuel/api/endpoints')

const vehicle: VehicleResponse = {
  id: 'vehicle00001',
  plateNumber: '12가3456',
  manufacturer: '기아',
  modelName: '카니발',
  modelYear: 2020,
  color: null,
  customColor: null,
  powertrain: 'COMBUSTION',
  fuelType: null,
  bodyType: null, photoId: null,
  odometer: 30000,
  overdueServiceCount: null,
  dueSoonServiceCount: null,
  role: 'OWNER',
  ownerNickname: null,
  currency: 'KRW',
}

function page(totalElements: number) {
  return { items: [], page: 0, size: 1, totalElements, totalPages: totalElements, hasNext: false }
}

function fuelSummary(recordCount: number, averageEfficiency: number | null = null): FuelSummaryResponse {
  return {
    recordCount,
    totalCost: null,
    currency: 'KRW',
    otherCurrencyRecordCount: 0,
    totalLiters: null,
    totalDistance: null,
    averageEfficiency,
    latestRecordId: null,
    resetPointId: null,
    longSegmentCount: 0,
    excludedSegmentCount: 0,
    trend: [],
  electric: { recordCount: 0, totalKwh: null, averageEfficiency: null, latestRecordId: null, resetPointId: null, longSegmentCount: 0, excludedSegmentCount: 0, trend: [] },
  }
}

describe('GettingStartedCard', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(fetchRecords).mockReset().mockResolvedValue(page(0))
    vi.mocked(fetchFuelSummary).mockReset().mockResolvedValue(fuelSummary(0))
    vi.mocked(registerRecord).mockReset()
  })

  it('빠른 정비가 일부 저장된 뒤 건수를 다시 읽어도 폼과 실패 문구가 남는다', async () => {
    // 엔진오일은 저장, 타이어는 실패
    vi.mocked(registerRecord)
      .mockResolvedValueOnce(undefined as never)
      .mockRejectedValueOnce(new Error('network'))
    const { queryClient } = renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={() => {}} />)

    fireEvent.click(await screen.findByRole('button', { name: '적기' }))
    fireEvent.click(within(screen.getByRole('group', { name: '엔진오일' })).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(within(screen.getByRole('group', { name: '타이어' })).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByText(/1건은 저장했고/)

    // 창으로 돌아오는 등 재조회. 이제 정비 1건이라 그 단계는 끝난 것으로 바뀜
    vi.mocked(fetchRecords).mockResolvedValue(page(1))
    await queryClient.invalidateQueries({ queryKey: queryKeys.gettingStarted(vehicle.id) })
    await waitFor(() => expect(screen.getByText('4단계 중 2단계 완료')).toBeTruthy())

    expect(screen.getByText(/1건은 저장했고/)).toBeTruthy()
    expect(screen.getByRole('group', { name: '타이어' })).toBeTruthy()
  })

  it('다시 읽힌 뒤에도 남은 폼의 닫기로 부모에게 알려 정비 목록이 새 기록을 읽게 한다', async () => {
    vi.mocked(registerRecord)
      .mockResolvedValueOnce(undefined as never)
      .mockRejectedValueOnce(new Error('network'))
    const onServicesSaved = vi.fn()
    const { queryClient } = renderWithProviders(
      <GettingStartedCard vehicle={vehicle} onServicesSaved={onServicesSaved} />,
    )

    fireEvent.click(await screen.findByRole('button', { name: '적기' }))
    fireEvent.click(within(screen.getByRole('group', { name: '엔진오일' })).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(within(screen.getByRole('group', { name: '타이어' })).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByText(/1건은 저장했고/)

    vi.mocked(fetchRecords).mockResolvedValue(page(1))
    await queryClient.invalidateQueries({ queryKey: queryKeys.gettingStarted(vehicle.id) })
    await waitFor(() => expect(screen.getByText('4단계 중 2단계 완료')).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(onServicesSaved).toHaveBeenCalledTimes(1)
  })

  it('빠른 정비를 연 채 네 단계가 다 끝난 것으로 다시 읽혀도 폼이 남고, 닫으면 부모에게 알린 뒤 카드가 사라진다', async () => {
    // 주유는 이미 2건에 연비까지. 정비만 남은 차
    vi.mocked(fetchFuelSummary).mockResolvedValue(fuelSummary(2, 15))
    vi.mocked(registerRecord)
      .mockResolvedValueOnce(undefined as never)
      .mockRejectedValueOnce(new Error('network'))
    const onServicesSaved = vi.fn()
    const { queryClient } = renderWithProviders(
      <GettingStartedCard vehicle={vehicle} onServicesSaved={onServicesSaved} />,
    )

    fireEvent.click(await screen.findByRole('button', { name: '적기' }))
    fireEvent.click(within(screen.getByRole('group', { name: '엔진오일' })).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(within(screen.getByRole('group', { name: '타이어' })).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByText(/1건은 저장했고/)

    // 다른 카드에서 주유를 저장해 다시 읽힘. 저장된 정비 1건으로 네 단계가 모두 끝남
    vi.mocked(fetchRecords).mockResolvedValue(page(1))
    await queryClient.invalidateQueries({ queryKey: queryKeys.gettingStarted(vehicle.id) })
    await waitFor(() => expect(screen.getByText('4단계 중 4단계 완료')).toBeTruthy())

    expect(screen.getByText(/1건은 저장했고/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(onServicesSaved).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/단계 완료/)).toBeNull()
  })

  it('주유가 2건이어도 연비가 아직 없으면 연비 단계는 끝나지 않는다', async () => {
    // 덜 채운 주유가 섞여 구간이 없음
    vi.mocked(fetchRecords).mockResolvedValue(page(1))
    vi.mocked(fetchFuelSummary).mockResolvedValue(fuelSummary(2))
    const { queryClient } = renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={() => {}} />)

    expect(await screen.findByText('4단계 중 3단계 완료')).toBeTruthy()

    // 다음 가득 주유로 연비가 나오면 카드가 사라짐
    vi.mocked(fetchFuelSummary).mockResolvedValue(fuelSummary(3, 15))
    await queryClient.invalidateQueries({ queryKey: queryKeys.gettingStarted(vehicle.id) })
    await waitFor(() => expect(screen.queryByText(/단계 완료/)).toBeNull())
  })

  it('안내를 닫으면 이 기기에 기억해 다시 열어도 안 보인다', async () => {
    localStorage.clear()
    renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: '안내 닫기' }))

    expect(screen.queryByText('시작하기')).toBeNull()
    expect(localStorage.getItem('odolog-getting-started-hidden:vehicle00001')).toBe('1')
    cleanup()

    renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={() => {}} />)
    await waitFor(() => expect(fetchRecords).toHaveBeenCalled())
    expect(screen.queryByText('시작하기')).toBeNull()
    localStorage.clear()
  })

  it('빠른 정비를 일부 저장한 채 안내를 닫으면 부모에게 알려 정비 목록을 다시 읽게 한다', async () => {
    localStorage.clear()
    vi.mocked(registerRecord).mockResolvedValueOnce({} as never).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const onServicesSaved = vi.fn()
    renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={onServicesSaved} />)

    fireEvent.click(await screen.findByRole('button', { name: '적기' }))
    fireEvent.click(within(screen.getByRole('group', { name: '엔진오일' })).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(within(screen.getByRole('group', { name: '타이어' })).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByRole('alert')

    fireEvent.click(screen.getByRole('button', { name: '안내 닫기' }))
    expect(onServicesSaved).toHaveBeenCalledTimes(1)
    localStorage.clear()
  })

  it('주유 단계의 버튼은 주유 카드로 옮겨 가고, 전기차는 충전으로 부른다', async () => {
    localStorage.clear()
    vi.mocked(fetchRecords).mockResolvedValue(page(1))
    const section = document.createElement('section')
    section.id = 'fuel-section'
    section.tabIndex = -1
    section.scrollIntoView = vi.fn()
    document.body.appendChild(section)

    renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: '주유 기록으로' }))
    expect(section.scrollIntoView).toHaveBeenCalled()
    expect(document.activeElement).toBe(section)
    cleanup()

    renderWithProviders(<GettingStartedCard vehicle={{ ...vehicle, powertrain: 'ELECTRIC' }} onServicesSaved={() => {}} />)
    expect(await screen.findByRole('button', { name: '충전 기록으로' })).toBeTruthy()
    section.remove()
  })
})

describe('GettingStartedCard 세부', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  beforeEach(() => {
    vi.mocked(fetchRecords).mockReset().mockResolvedValue(page(0))
    vi.mocked(fetchFuelSummary).mockReset().mockResolvedValue(fuelSummary(0))
  })

  it('저장소가 막혀 있어도 안내는 보이고, 닫으면 이번 화면에서는 닫힌다', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={() => {}} />)

    fireEvent.click(await screen.findByRole('button', { name: '안내 닫기' }))
    expect(screen.queryByText('시작하기')).toBeNull()
  })

  it('빠른 정비를 열었다가 취소하면 닫고 여는 버튼이 돌아온다', async () => {
    renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={() => {}} />)

    fireEvent.click(await screen.findByRole('button', { name: '적기' }))
    expect(screen.queryByRole('button', { name: '적기' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '취소' }))

    expect(await screen.findByRole('button', { name: '적기' })).toBeTruthy()
  })

  it('기준점·뺀 구간·전비만 있어도 연비 단계는 끝난 것', async () => {
    const electric = { ...fuelSummary(0).electric }
    // 대조: 연비가 하나도 없으면 같은 기다림 뒤에 카드가 있음
    vi.mocked(fetchRecords).mockResolvedValue(page(1))
    vi.mocked(fetchFuelSummary).mockResolvedValue(fuelSummary(2))
    renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={() => {}} />)
    await waitFor(() => expect(fetchFuelSummary).toHaveBeenCalled())
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(screen.getByText('시작하기')).toBeTruthy()
    cleanup()
    vi.mocked(fetchFuelSummary).mockClear()

    for (const summary of [
      { ...fuelSummary(2), resetPointId: 'FUEL00000001' },
      { ...fuelSummary(2), excludedSegmentCount: 1 },
      { ...fuelSummary(2), electric: { ...electric, averageEfficiency: 6 } },
      { ...fuelSummary(2), electric: { ...electric, longSegmentCount: 1 } },
      { ...fuelSummary(2), electric: { ...electric, resetPointId: 'FUEL00000002' } },
    ]) {
      vi.mocked(fetchRecords).mockResolvedValue(page(1))
      vi.mocked(fetchFuelSummary).mockResolvedValue(summary)
      renderWithProviders(<GettingStartedCard vehicle={vehicle} onServicesSaved={() => {}} />)
      await waitFor(() => expect(fetchFuelSummary).toHaveBeenCalled())
      // 응답을 다 받은 뒤. 받기 전에도 카드는 없어서 기다리지 않으면 아무것도 보지 못함
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
      expect(screen.queryByText('시작하기')).toBeNull()
      cleanup()
      vi.mocked(fetchFuelSummary).mockClear()
    }
  })
})
