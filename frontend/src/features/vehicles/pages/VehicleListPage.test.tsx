import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { VehicleResponse } from '@/features/vehicles/api/types'
import { VehicleListPage } from '@/features/vehicles/pages/VehicleListPage'
import type { PageResponse } from '@/shared/api/types'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

// 캔버스 그림이라 jsdom 에서 못 그림
vi.mock('@/shared/ui/companion', () => ({ Companion: () => null }))

vi.mock('@/features/vehicles/api/endpoints', () => ({ fetchVehicles: vi.fn() }))
const { fetchVehicles } = await import('@/features/vehicles/api/endpoints')

function vehicle(partial: Partial<VehicleResponse> = {}): VehicleResponse {
  return {
    id: 'VEH000000001',
    plateNumber: '12가3456',
    manufacturer: '현대',
    modelName: '아반떼',
    modelYear: 2023,
    odometer: 45000,
    color: null,
    customColor: null,
    powertrain: 'COMBUSTION',
    fuelType: null,
  bodyType: null,
  photoId: null,
    overdueServiceCount: 0,
    dueSoonServiceCount: 0,
    role: 'OWNER',
    ownerNickname: null,
    currency: 'KRW',
    ...partial,
  }
}

function page(items: VehicleResponse[], pageNo = 0, totalPages = 1, total = items.length): PageResponse<VehicleResponse> {
  return { items, page: pageNo, size: 10, totalElements: total, totalPages, hasNext: pageNo < totalPages - 1 }
}

function renderList() {
  return renderWithProviders(
    <MemoryRouter>
      <VehicleListPage />
    </MemoryRouter>,
  )
}

describe('VehicleListPage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(fetchVehicles).mockReset()
  })

  it('행마다 번호판·이름·연식·주행거리, 대수는 설명에', async () => {
    vi.mocked(fetchVehicles).mockResolvedValue(page([vehicle(), vehicle({ id: 'VEH000000002', modelYear: null, odometer: 1234567 })]))
    renderList()

    expect(await screen.findByText('2대를 관리 중입니다.')).toBeTruthy()
    expect(screen.getAllByText('현대 아반떼')).toHaveLength(2)
    expect(screen.getByText('2023년식')).toBeTruthy()
    expect(screen.getByText('연식 미상')).toBeTruthy()
    expect(screen.getByText('1,234,567')).toBeTruthy()
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toContain('/vehicles/VEH000000002')
  })

  it('지남·곧 수는 있을 때만 배지로', async () => {
    vi.mocked(fetchVehicles).mockResolvedValue(
      page([vehicle({ overdueServiceCount: 2, dueSoonServiceCount: 1 }), vehicle({ id: 'VEH000000002', overdueServiceCount: null, dueSoonServiceCount: null })]),
    )
    renderList()

    expect(await screen.findByText('정비 2건 지남')).toBeTruthy()
    expect(screen.getByText('정비 1건 곧')).toBeTruthy()
    expect(screen.getAllByText(/건 지남/)).toHaveLength(1)
  })

  it('공유받은 차는 주인을 같이 적는다', async () => {
    vi.mocked(fetchVehicles).mockResolvedValue(page([vehicle({ role: 'MEMBER', ownerNickname: '엄마' })]))
    renderList()

    expect(await screen.findByText('2023년식 · 엄마 님이 공유함')).toBeTruthy()
  })

  it('색을 고른 차가 있으면 행마다 견본 자리, 색 이름은 낭독기에', async () => {
    vi.mocked(fetchVehicles).mockResolvedValue(page([vehicle({ color: 'RED' }), vehicle({ id: 'VEH000000002' })]))
    renderList()

    expect((await screen.findByText(/빨강/)).className).toBe('sr-only')
    const marks = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/vehicles/VEH')).map((a) => a.firstElementChild)
    expect(marks.map((mark) => mark?.getAttribute('aria-hidden'))).toEqual(['true', 'true'])
  })

  it('직접 고른 색도 견본과 이름', async () => {
    vi.mocked(fetchVehicles).mockResolvedValue(page([vehicle({ customColor: '#1F8A8C' })]))
    renderList()

    expect((await screen.findByText(/직접 고른 색/)).className).toBe('sr-only')
    const mark = screen.getByText('현대 아반떼').closest('a')?.firstElementChild as HTMLElement
    expect(mark.style.backgroundColor).toBe('rgb(31, 138, 140)')
  })

  it('아무 차도 색이 없으면 견본 자리를 두지 않는다 — 모르는 색도', async () => {
    vi.mocked(fetchVehicles).mockResolvedValue(page([vehicle({ color: 'PURPLE' })]))
    renderList()

    const row = (await screen.findByText('현대 아반떼')).closest('a')
    expect(row?.firstElementChild?.tagName).toBe('DIV')
  })

  it('0대면 첫 차량 등록 권유, 위쪽 등록 버튼은 없다', async () => {
    vi.mocked(fetchVehicles).mockResolvedValue(page([], 0, 0, 0))
    renderList()

    expect(await screen.findByText('아직 등록된 차량이 없습니다')).toBeTruthy()
    expect([...document.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/vehicles/new'])
  })

  it('처음 조회가 실패하면 머리말 아래 오류 문구', async () => {
    vi.mocked(fetchVehicles).mockRejectedValue(new TypeError('Failed to fetch'))
    renderList()

    expect((await screen.findByRole('alert')).textContent).toBe('차량 목록을 불러오지 못했습니다.')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('내 차량')
  })

  it('다음 쪽을 누르면 그 쪽을 묻고 보여 준다', async () => {
    vi.mocked(fetchVehicles).mockImplementation(async (pageNo: number) =>
      pageNo === 0
        ? page([vehicle({ plateNumber: '첫쪽' })], 0, 2, 11)
        : page([vehicle({ id: 'VEH000000011', plateNumber: '둘째쪽' })], 1, 2, 11),
    )
    renderList()
    await screen.findByText('첫쪽')

    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))

    expect(await screen.findByText('둘째쪽')).toBeTruthy()
    expect(screen.getByText('2 / 2')).toBeTruthy()
  })

  it('다음 쪽 조회가 실패해도 받아 둔 쪽은 남기고 오류만 덧붙인다', async () => {
    vi.mocked(fetchVehicles).mockImplementation(async (pageNo: number) => {
      if (pageNo === 1) throw new TypeError('Failed to fetch')
      return page([vehicle({ plateNumber: '첫쪽' })], 0, 2, 11)
    })
    renderList()
    await screen.findByText('첫쪽')

    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('첫쪽')).toBeTruthy()
  })

  it('지워져 범위를 넘은 쪽이면 마지막 쪽을 다시 묻는다', async () => {
    let calls = 0
    vi.mocked(fetchVehicles).mockImplementation(async (pageNo: number) => {
      calls += 1
      if (calls === 1) return page([vehicle({ plateNumber: '첫쪽' })], 0, 2, 11)
      if (pageNo === 1) return page([], 1, 1, 10)
      return page([vehicle({ plateNumber: '첫쪽' })], 0, 1, 10)
    })
    renderList()
    await screen.findByText('첫쪽')
    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))

    await waitFor(() => expect(vi.mocked(fetchVehicles).mock.calls.at(-1)?.[0]).toBe(0))
    expect(await screen.findByText('첫쪽')).toBeTruthy()
  })
})
