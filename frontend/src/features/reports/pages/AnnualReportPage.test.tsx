import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchAnnualReport } from '@/features/reports/api/endpoints'
import type { NextServiceResponse } from '@/features/maintenance/api/types'
import type { AnnualReport } from '@/features/reports/api/types'
import { AnnualReportCard } from '@/features/reports/components/AnnualReportCard'
import { AnnualReportPage } from '@/features/reports/pages/AnnualReportPage'
import { ApiError } from '@/shared/api/client'
import { createFormatter } from '@/shared/lib/format'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/reports/api/endpoints', () => ({ fetchAnnualReport: vi.fn() }))

const THIS_YEAR = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric' }).format(new Date()))

function report(year: number, overrides: Partial<AnnualReport> = {}): AnnualReport {
  return {
    vehicle: { id: 'V10', plateNumber: '12가3456', manufacturer: '현대', modelName: '아반떼', powertrain: 'COMBUSTION' },
    year,
    years: [THIS_YEAR, THIS_YEAR - 1],
    today: `${THIS_YEAR}-01-02`,
    currency: 'KRW',
    recordCount: 3,
    otherCurrencyCount: 0,
    totalCost: 1000000,
    fuelCost: 70000,
    maintenanceCost: 80000,
    expenseCost: 850000,
    monthly: Array.from({ length: 12 }, (_, index) => ({
      month: `${year}-${String(index + 1).padStart(2, '0')}`,
      cost: index === 2 ? 1000000 : 0,
      maintenanceCost: index === 2 ? 80000 : 0,
      fuelCost: index === 2 ? 70000 : 0,
      expenseCost: index === 2 ? 850000 : 0,
      count: index === 2 ? 3 : 0,
    })),
    distance: { km: 12000, from: `${year - 1}-12-20`, to: `${year}-11-30`, costPerKm: 83.33 },
    services: [
      { id: 'S1', date: `${year}-03-02`, type: 'ENGINE_OIL', customTypeName: null, odometer: 15000, cost: 80000, currency: 'KRW' },
      { id: 'S2', date: `${year}-04-02`, type: 'OTHER', customTypeName: '세차', odometer: null, cost: null, currency: 'KRW' },
      { id: 'S3', date: `${year}-05-02`, type: 'TIRE', customTypeName: null, odometer: 16000, cost: 0, currency: 'KRW' },
    ],
    nextServices: [],
    ...overrides,
  }
}

function empty(year: number) {
  return report(year, {
    recordCount: 0,
    totalCost: 0,
    fuelCost: 0,
    maintenanceCost: 0,
    expenseCost: 0,
    distance: null,
    services: [],
    monthly: report(year).monthly.map((month) => ({ ...month, cost: 0, maintenanceCost: 0, fuelCost: 0, expenseCost: 0, count: 0 })),
  })
}

function Address() {
  const { pathname, search } = useLocation()
  return <output>{pathname + search}</output>
}

function open(search = '', overrides: Parameters<typeof renderWithProviders>[1] = {}) {
  return renderWithProviders(
    <MemoryRouter initialEntries={[`/vehicles/V10/report${search}`]}>
      <Routes>
        <Route path="/vehicles/:vehicleId/report" element={<AnnualReportPage />} />
      </Routes>
      <Address />
    </MemoryRouter>,
    overrides,
  )
}

/** 이름표 옆의 값 */
function figure(label: string) {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent
}

beforeEach(() => {
  vi.mocked(fetchAnnualReport).mockReset()
  vi.mocked(fetchAnnualReport).mockImplementation((_, year) => Promise.resolve(report(year)))
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('AnnualReportPage', () => {
  it('합계·구성·거리·km당 비용·정비 이력을 보여 준다', async () => {
    open(`?year=${THIS_YEAR - 1}`)

    expect(await screen.findByRole('heading', { level: 1, name: `${THIS_YEAR - 1}년 차량 리포트` })).toBeTruthy()
    expect(fetchAnnualReport).toHaveBeenCalledWith('V10', THIS_YEAR - 1)
    await screen.findByText('1,000,000')
    expect(figure('주유')).toBe('70,000원')
    expect(figure('정비')).toBe('80,000원')
    expect(figure('기타 지출')).toBe('850,000원')
    expect(figure('주행 거리')).toBe('12,000km')
    expect(figure('km당 비용')).toBe('83원')
    // 막대는 열두 달
    expect(screen.getAllByRole('img')).toHaveLength(12)

    const table = screen.getAllByRole('table').find((element) => within(element).queryByText('엔진오일') !== null)!
    const cells = within(table).getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))
    // 모르는 값은 —, 무료는 0원
    // 항목 칸에는 폰에서만 보이는 주행거리가 함께 있음
    expect(cells[0].slice(1)).toEqual(['엔진오일15,000km', '15,000km', '80,000원'])
    expect(cells[1].slice(1)).toEqual(['세차', '—', '—'])
    expect(cells[2][3]).toBe('0원')
  })

  it('기록 없는 해도 열두 칸과 — 로 보이고 깨지지 않는다', async () => {
    vi.mocked(fetchAnnualReport).mockResolvedValue(empty(THIS_YEAR))
    open()

    expect(await screen.findByText(`${THIS_YEAR}년에 적은 기록이 없습니다.`)).toBeTruthy()
    expect(figure('주행 거리')).toBe('—')
    expect(figure('km당 비용')).toBe('—')
    expect(screen.getAllByRole('img')).toHaveLength(12)
    expect(screen.getByText('이 해에 적은 정비가 없습니다.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/NaN|undefined|Infinity/)
  })

  it('해를 고르면 주소와 내용이 그 해로 바뀐다', async () => {
    open()
    await screen.findByText('1,000,000')

    fireEvent.change(screen.getByLabelText('연도'), { target: { value: String(THIS_YEAR - 1) } })

    expect(await screen.findByRole('heading', { level: 1, name: `${THIS_YEAR - 1}년 차량 리포트` })).toBeTruthy()
    expect(screen.getByText(`/vehicles/V10/report?year=${THIS_YEAR - 1}`)).toBeTruthy()
  })

  it.each(['?year=abc', '?year=9999', '?year=1800', '?year='])('볼 수 없는 해(%s)는 올해로', async (search) => {
    open(search)
    await screen.findByText('1,000,000')
    expect(fetchAnnualReport).toHaveBeenCalledWith('V10', THIS_YEAR)
  })

  it('마일 사용자에게는 마일당 비용', async () => {
    open('', {
      unitSystem: 'MPG_US',
      f: createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'MPG_US', currency: 'KRW' }),
    })
    await screen.findByText('1,000,000')
    // 83.33 × 1.609344 = 134.1
    expect(figure('mi당 비용')).toBe('134원')
  })

  it('전기차는 주유 대신 충전, 뺀 통화는 건수로 밝힌다', async () => {
    const base = report(THIS_YEAR)
    vi.mocked(fetchAnnualReport).mockResolvedValue({
      ...base,
      vehicle: { ...base.vehicle, powertrain: 'ELECTRIC' },
      otherCurrencyCount: 2,
    })
    open()
    await screen.findByText('1,000,000')
    expect(figure('충전')).toBe('70,000원')
    expect(screen.getByText(/기록 2건은 금액 합계와 차트에서 뺐습니다/)).toBeTruthy()
  })

  it('버튼은 인쇄 창을 열고, 인쇄하는 동안만 문서 제목이 파일 이름이 된다', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    document.title = '오도로그'
    open()
    await screen.findByText('1,000,000')

    fireEvent.click(screen.getByRole('button', { name: 'PDF로 저장' }))
    expect(print).toHaveBeenCalledTimes(1)

    fireEvent(window, new Event('beforeprint'))
    expect(document.title).toBe(`오도로그 ${THIS_YEAR} 현대 아반떼 12가3456`)
    fireEvent(window, new Event('afterprint'))
    expect(document.title).toBe('오도로그')
    vi.unstubAllGlobals()
  })

  it('다음 정비는 오늘 날짜와 함께 지남·곧·남은 양을 밝힌다. 만든 종류는 그 이름으로', async () => {
    const next = (overrides: Partial<NextServiceResponse>): NextServiceResponse => ({
      type: 'ENGINE_OIL',
      lastServiceOdometer: 10000,
      nextServiceOdometer: 15000,
      lastServiceDate: '2026-01-01',
      nextServiceDate: null,
      overdue: false,
      dueSoon: false,
      intervalKm: 5000,
      intervalMonths: null,
      customized: false,
      customIntervalKm: null,
      customIntervalMonths: null,
      defaultIntervalKm: 5000,
      defaultIntervalMonths: 6,
      estimatedServiceDate: null,
      customTypeId: null,
      customTypeName: null,
      remainingKm: null,
      remainingDays: null,
      ...overrides,
    })
    vi.mocked(fetchAnnualReport).mockResolvedValue(
      report(THIS_YEAR - 1, {
        today: '2026-12-24',
        nextServices: [
          next({ overdue: true, remainingKm: -320 }),
          next({ type: 'OTHER', customTypeId: 'TYPE1', customTypeName: '세차', dueSoon: true, remainingKm: 640 }),
          next({ type: 'BATTERY', remainingKm: 9000 }),
        ],
      }),
    )
    open(`?year=${THIS_YEAR - 1}`)

    // 지난 해의 리포트여도 오늘 판정
    expect(await screen.findByText('2026. 12. 24. 기준입니다.')).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '엔진오일지남320km 지남',
      '세차곧640km 남음',
      '배터리9,000km 남음',
    ])
  })

  it('실패하면 이유를 말하고, 인쇄는 막고, 다른 해는 고를 수 있다', async () => {
    vi.mocked(fetchAnnualReport).mockRejectedValue(new ApiError(404, '없음', { code: 'VEHICLE_NOT_FOUND' }))
    open(`?year=${THIS_YEAR - 3}`)

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'PDF로 저장' }) as HTMLButtonElement).disabled).toBe(true)
    expect(within(screen.getByLabelText('연도')).getAllByRole('option').map((option) => option.textContent)).toEqual([
      `${THIS_YEAR}년`,
      `${THIS_YEAR - 3}년`,
    ])
  })
})

describe('AnnualReportCard', () => {
  it('고를 수 있는 해마다 그 해의 리포트로 가는 링크', async () => {
    renderWithProviders(
      <MemoryRouter>
        <AnnualReportCard vehicleId="V10" />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(2))
    expect(screen.getByRole('link', { name: `${THIS_YEAR - 1}년 리포트 보기` }).getAttribute('href')).toBe(
      `/vehicles/V10/report?year=${THIS_YEAR - 1}`,
    )
  })

  it('못 받으면 카드 안에서 알리고 링크를 만들지 않는다', async () => {
    vi.mocked(fetchAnnualReport).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(
      <MemoryRouter>
        <AnnualReportCard vehicleId="V10" />
      </MemoryRouter>,
    )

    expect((await screen.findByRole('alert')).textContent).toBe('리포트를 불러오지 못했습니다.')
    expect(screen.queryByRole('link')).toBeNull()
  })
})
