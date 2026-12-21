import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { NextServiceResponse } from '@/features/maintenance/api/types'
import { NextServiceCard } from '@/features/maintenance/components/NextServiceCard'
import { createFormatter } from '@/shared/lib/format'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/maintenance/api/endpoints', () => ({
  fetchNextServices: vi.fn(),
  changeServiceInterval: vi.fn(),
}))
const { fetchNextServices, changeServiceInterval } = await import('@/features/maintenance/api/endpoints')
const f = createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' })

function next(partial: Partial<NextServiceResponse> = {}): NextServiceResponse {
  return {
    type: 'ENGINE_OIL',
    lastServiceOdometer: 40000,
    nextServiceOdometer: 50000,
    lastServiceDate: '2026-06-01',
    nextServiceDate: '2027-06-01',
    overdue: false,
    dueSoon: false,
    intervalKm: 10000,
    intervalMonths: 12,
    customized: false,
    customIntervalKm: null,
    customIntervalMonths: null,
    defaultIntervalKm: 10000,
    defaultIntervalMonths: 12,
    estimatedServiceDate: null,
    customTypeId: null,
    customTypeName: null,
    ...partial,
  }
}

function renderCard(props: { canEditIntervals?: boolean } = {}, overrides = {}) {
  return renderWithProviders(
    <MemoryRouter>
      <NextServiceCard vehicleId="V1" {...props} />
    </MemoryRouter>,
    overrides,
  )
}

describe('NextServiceCard', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(fetchNextServices).mockReset()
    vi.mocked(changeServiceInterval).mockReset()
  })

  it('이력이 없으면 안내', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([])
    renderCard()
    expect(await screen.findByText(/아직 계산할 이력이 없습니다/)).toBeTruthy()
  })

  it('남은 양을 홈과 같은 문구로 보인다 — 지났으면 지난 기준만, 서버 값이 없으면(옛 서버) 줄 없음', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([
      next({ overdue: true, remainingKm: -120, remainingDays: 30 }),
      next({ type: 'TIRE', remainingKm: 18380, remainingDays: 10 }),
      next({ type: 'COOLANT' }),
    ])
    renderCard()

    expect(await screen.findByText(`${f.distance(120)} 지남`)).toBeTruthy()
    expect(screen.getByText(`${f.distance(18380)} 또는 10일 남음`)).toBeTruthy()
    expect(screen.queryAllByText(/. (남음|지남)$/)).toHaveLength(2)
  })

  it('다음 시점은 거리 또는 날짜, 마지막 정비와 예상 날짜도', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([next({ estimatedServiceDate: '2027-02-01', overdue: true })])
    renderCard()

    expect(await screen.findByText('엔진오일')).toBeTruthy()
    expect(screen.getByText('지남')).toBeTruthy()
    expect(screen.getByText(f.distance(50000))).toBeTruthy()
    expect(screen.getByText(f.date('2027-06-01'))).toBeTruthy()
    expect(screen.getByText(`예상 ${f.date('2027-02-01')}`)).toBeTruthy()
    expect(screen.getByText(/^마지막 /).textContent).toContain('40,000')
  })

  it('주기가 없는 종류는 권장 주기 없음', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([
      next({ type: 'OTHER', nextServiceOdometer: null, nextServiceDate: null }),
    ])
    renderCard()
    expect(await screen.findByText('권장 주기 없음')).toBeTruthy()
  })

  it('만든 종류는 그 이름, 주기는 내 정보로 가는 링크', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([
      next({ type: 'OTHER', customTypeId: 'TYPE00000001', customTypeName: '블랙박스 점검' }),
    ])
    renderCard()
    expect(await screen.findByText('블랙박스 점검')).toBeTruthy()
    expect(screen.getByLabelText(/블랙박스 점검 주기는 내 정보/).getAttribute('href')).toBe('/me#service-types')
  })

  it('공유받은 차에서는 주기를 고치는 버튼이 없다', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([next()])
    renderCard({ canEditIntervals: false })
    await screen.findByText('엔진오일')
    expect(screen.queryByRole('button', { name: /주기/ })).toBeNull()
  })

  it('주기를 바꾸면 두 칸을 함께 보내고 다시 읽는다 — 빈 칸은 기본값(null)', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([next()])
    vi.mocked(changeServiceInterval).mockResolvedValue(undefined)
    renderCard()

    fireEvent.click(await screen.findByRole('button', { name: '엔진오일 주기' }))
    const km = screen.getByLabelText('주행거리 주기 (km)') as HTMLInputElement
    expect(km.placeholder).toBe('10000')
    fireEvent.change(km, { target: { value: '8000' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() =>
      expect(changeServiceInterval).toHaveBeenCalledWith('V1', 'ENGINE_OIL', { intervalKm: 8000, intervalMonths: null }),
    )
    await waitFor(() => expect(fetchNextServices).toHaveBeenCalledTimes(2))
    expect(screen.queryByLabelText('주행거리 주기 (km)')).toBeNull()
  })

  it('바꾼 주기는 "주기 변경됨", 마일 사용자가 거리 칸을 안 건드리면 저장된 km 그대로', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([
      next({ customized: true, customIntervalKm: 8000, customIntervalMonths: 6 }),
    ])
    vi.mocked(changeServiceInterval).mockResolvedValue(undefined)
    renderCard({}, {
      unitSystem: 'MPG_US',
      f: createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'MPG_US', currency: 'KRW' }),
    })

    fireEvent.click(await screen.findByRole('button', { name: '엔진오일 주기 변경됨' }))
    expect((screen.getByLabelText('주행거리 주기 (mi)') as HTMLInputElement).value).toBe('4971')
    fireEvent.change(screen.getByLabelText('기간 주기 (개월)'), { target: { value: '9' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() =>
      expect(changeServiceInterval).toHaveBeenCalledWith('V1', 'ENGINE_OIL', { intervalKm: 8000, intervalMonths: 9 }),
    )
  })

  it('저장이 실패하면 폼을 남기고 알린다', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([next()])
    vi.mocked(changeServiceInterval).mockRejectedValue(new TypeError('Failed to fetch'))
    renderCard()

    fireEvent.click(await screen.findByRole('button', { name: '엔진오일 주기' }))
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    expect((await screen.findByRole('alert')).textContent).toBe('주기를 저장하지 못했습니다.')
    expect(screen.getByLabelText('주행거리 주기 (km)')).toBeTruthy()
  })

  it('같은 버튼을 다시 누르면 폼을 닫는다', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([next()])
    renderCard()
    const toggle = await screen.findByRole('button', { name: '엔진오일 주기' })
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(toggle)
    expect(screen.queryByLabelText('주행거리 주기 (km)')).toBeNull()
  })

  it('못 받으면 오류 문구', async () => {
    vi.mocked(fetchNextServices).mockRejectedValue(new TypeError('Failed to fetch'))
    renderCard()
    expect((await screen.findByRole('alert')).textContent).toBe('다음 정비 시점을 불러오지 못했습니다.')
  })
})

describe('NextServiceCard 세부', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(fetchNextServices).mockReset()
    vi.mocked(changeServiceInterval).mockReset()
  })

  it('곧은 지남보다 낮은 표시, 그때 주행거리를 모르면 마지막 정비는 날짜만', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([
      next({ dueSoon: true }),
      next({ type: 'WIPER', lastServiceOdometer: null }),
    ])
    const { container } = renderCard()

    expect(await screen.findByText('곧')).toBeTruthy()
    expect(screen.queryByText('지남')).toBeNull()
    const lasts = Array.from(container.querySelectorAll('*')).filter((node) => node.textContent?.startsWith('마지막 ') && node.children.length === 0)
    expect(lasts).toHaveLength(2)
    expect(lasts[1].textContent).not.toContain('km')
  })

  it('주기 폼의 자리 글자는 기본 주기, 기본이 없으면 없음', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([
      next({ type: 'BATTERY', defaultIntervalKm: null, defaultIntervalMonths: null, intervalKm: null, intervalMonths: null }),
    ])
    renderCard()

    fireEvent.click(await screen.findByRole('button', { name: '배터리 주기' }))
    expect(screen.getByLabelText<HTMLInputElement>('주행거리 주기 (km)').placeholder).toBe('없음')
    expect(screen.getByLabelText<HTMLInputElement>(/기간 주기/).placeholder).toBe('없음')
  })

  it('저장하면 폼을 닫고 다시 읽는다, 취소하면 그냥 닫는다', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([next()])
    vi.mocked(changeServiceInterval).mockResolvedValue(undefined as never)
    renderCard()

    fireEvent.click(await screen.findByRole('button', { name: '엔진오일 주기' }))
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.queryByLabelText('주행거리 주기 (km)')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '엔진오일 주기' }))
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(screen.queryByLabelText('주행거리 주기 (km)')).toBeNull())
    await waitFor(() => expect(fetchNextServices).toHaveBeenCalledTimes(2))
  })

  it('받아 둔 목록이 있는데 다시 읽기가 실패하면 목록 위에 한 줄', async () => {
    vi.mocked(fetchNextServices).mockResolvedValue([next()])
    const { queryClient } = renderCard()
    await screen.findByText('엔진오일')

    vi.mocked(fetchNextServices).mockRejectedValue(new TypeError('Failed to fetch'))
    await queryClient.refetchQueries()

    expect((await screen.findByRole('alert')).className).toContain('mb-5')
    expect(screen.getByText('엔진오일')).toBeTruthy()
  })
})
