import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { act } from 'react'
import type { Ref } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { VehicleResponse } from '@/features/vehicles/api/types'
import { VehicleDetailPage } from '@/features/vehicles/pages/VehicleDetailPage'
import { ApiError } from '@/shared/api/client'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'
import type { RecordListHandle } from '@/shared/lib/hooks/useRecordList'

vi.mock('@/features/vehicles/api/endpoints', () => ({ fetchVehicle: vi.fn(), deleteVehicle: vi.fn() }))
// 카드마다 자기 시험이 있다. 여기서는 어느 카드가 어떤 값으로 놓이는지만
// 카드마다 자기 시험이 있다. 여기서는 어느 카드가 어떤 값으로 놓이는지와 페이지가 넘긴 콜백만
const spy = vi.hoisted(() => ({ opened: [] as string[], props: {} as Record<string, Record<string, unknown>> }))
vi.mock('@/features/maintenance/components/MaintenanceSection', async () => {
  const { useImperativeHandle } = await import('react')
  return {
    MaintenanceSection: (props: { ref?: Ref<RecordListHandle> }) => {
      useImperativeHandle(props.ref, () => ({ openNew: () => spy.opened.push('maintenance') }))
      spy.props.maintenance = props
      return <p>정비 카드</p>
    },
  }
})
vi.mock('@/features/fuel/components/FuelSection', async () => {
  const { useImperativeHandle } = await import('react')
  return {
    FuelSection: (props: { ref?: Ref<RecordListHandle> }) => {
      useImperativeHandle(props.ref, () => ({ openNew: () => spy.opened.push('fuel') }))
      spy.props.fuel = props
      return <p>주유 카드</p>
    },
  }
})
vi.mock('@/features/expenses/components/ExpenseSection', async () => {
  const { useImperativeHandle } = await import('react')
  return {
    ExpenseSection: (props: { currency: string; ref?: Ref<RecordListHandle> }) => {
      useImperativeHandle(props.ref, () => ({ openNew: () => spy.opened.push('expense') }))
      return <p>지출 카드 {props.currency}</p>
    },
  }
})
vi.mock('@/features/renewals/components/RenewalCard', () => ({ RenewalCard: () => <p>일정 카드</p> }))
vi.mock('@/features/fuel/components/FuelSummaryCard', () => ({
  FuelSummaryCard: ({ powertrain }: { powertrain: string }) => <p>연비 카드 {powertrain}</p>,
}))
vi.mock('@/features/reports/components/AnnualReportCard', () => ({
  AnnualReportCard: ({ vehicleId }: { vehicleId: string }) => <p>리포트 카드 {vehicleId}</p>,
}))
// 그림은 자기 시험과 E2E 가 봄. 여기서는 어떤 종류·색으로 놓이는지만
vi.mock('@/features/vehicles/components/CarStage', () => ({
  CarStage: ({ bodyType, color }: { bodyType: string; color: string | null }) => <p>차 그림 {bodyType} {String(color)}</p>,
}))
vi.mock('@/features/maintenance/components/DistanceRoad', () => ({ DistanceRoad: () => null }))
vi.mock('@/features/maintenance/components/NextServiceCard', () => ({
  NextServiceCard: ({ canEditIntervals }: { canEditIntervals: boolean }) => <p>다음 정비 {String(canEditIntervals)}</p>,
}))
vi.mock('@/features/shares/components/ShareCard', () => ({ ShareCard: () => <p>공유 카드</p> }))
vi.mock('@/features/shares/components/MemberNotice', () => ({
  MemberNotice: ({ ownerNickname, onLeft }: { ownerNickname: string; onLeft: () => void }) => (
    <button type="button" onClick={onLeft}>
      그만두기 {ownerNickname}
    </button>
  ),
}))
vi.mock('@/features/vehicles/components/VehicleInfoForm', () => ({
  VehicleInfoForm: (props: Record<string, unknown>) => {
    spy.props.info = props
    return <p>차량 정보 카드</p>
  },
}))
vi.mock('@/features/vehicles/components/GettingStartedCard', () => ({
  GettingStartedCard: (props: Record<string, unknown>) => {
    spy.props.gettingStarted = props
    return null
  },
}))
vi.mock('@/features/vehicles/components/OdometerForm', () => ({
  OdometerForm: (props: Record<string, unknown>) => {
    spy.props.odometer = props
    return null
  },
}))

const { fetchVehicle, deleteVehicle } = await import('@/features/vehicles/api/endpoints')

const vehicle: VehicleResponse = {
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
}

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderPage() {
  return renderWithProviders(
    <MemoryRouter initialEntries={['/vehicles/VEH000000001']}>
      <Routes>
        <Route path="/vehicles/:vehicleId" element={<VehicleDetailPage />} />
        <Route path="/vehicles" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('VehicleDetailPage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(fetchVehicle).mockReset()
    vi.mocked(deleteVehicle).mockReset()
    window.matchMedia = vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as never
  })

  it('차 그림은 고른 종류로, 안 골랐으면 모델명으로, 모르면 없다', async () => {
    vi.mocked(fetchVehicle).mockResolvedValue({ ...vehicle, bodyType: 'COUPE', color: 'RED' })
    renderPage()
    expect(await screen.findByText('차 그림 COUPE RED')).toBeTruthy()
    cleanup()

    vi.mocked(fetchVehicle).mockResolvedValue(vehicle)
    renderPage()
    expect(await screen.findByText('차 그림 SEDAN null')).toBeTruthy()
    cleanup()

    vi.mocked(fetchVehicle).mockResolvedValue({ ...vehicle, modelName: '붕붕이' })
    renderPage()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText(/^차 그림 [A-Z]/)).toBeNull()
  })

  it('머리말은 제조사·모델, 위에 번호판, 설명은 연식', async () => {
    vi.mocked(fetchVehicle).mockResolvedValue(vehicle)
    renderPage()
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('현대 아반떼')
    expect(screen.getByText('12가3456')).toBeTruthy()
    expect(screen.getByText('2023년식')).toBeTruthy()
  })

  it('주인은 차량 정보·공유 카드·주기 수정·차량 삭제를 본다', async () => {
    vi.mocked(fetchVehicle).mockResolvedValue(vehicle)
    renderPage()
    expect(await screen.findAllByText('차량 정보 카드')).toHaveLength(1)
    expect(screen.getByText('공유 카드')).toBeTruthy()
    expect(screen.getByText('다음 정비 true')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: '차량 삭제' }).length).toBeGreaterThan(0)
  })

  it('한 열(좁은 화면)이면 차량 정보·공유 카드가 기록 아래, 두 열이면 다음 정비보다 앞', async () => {
    vi.mocked(fetchVehicle).mockResolvedValue(vehicle)
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never
    renderPage()
    const info = await screen.findByText('차량 정보 카드')
    const next = screen.getByText('다음 정비 true')
    expect(next.compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    cleanup()

    window.matchMedia = vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as never
    renderPage()
    const wideInfo = await screen.findByText('차량 정보 카드')
    expect(wideInfo.compareDocumentPosition(screen.getByText('다음 정비 true')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('공유받은 차는 그 카드들 대신 그만두기, 주기는 못 고치고 금액은 주인 통화로', async () => {
    vi.mocked(fetchVehicle).mockResolvedValue({ ...vehicle, role: 'MEMBER', ownerNickname: '엄마', currency: 'USD' })
    renderPage()
    expect(await screen.findByText('다음 정비 false')).toBeTruthy()
    expect(screen.queryByText('차량 정보 카드')).toBeNull()
    expect(screen.queryByText('공유 카드')).toBeNull()
    expect(screen.queryByRole('button', { name: '차량 삭제' })).toBeNull()
    expect(screen.getAllByText('그만두기 엄마').length).toBeGreaterThan(0)
    expect(screen.getByText('지출 카드 USD')).toBeTruthy()
    expect(screen.getByText('2023년식 · 엄마 님이 공유함')).toBeTruthy()
  })

  it('그만두면 목록으로 가고 그 차의 캐시를 버린다', async () => {
    vi.mocked(fetchVehicle).mockResolvedValue({ ...vehicle, role: 'MEMBER', ownerNickname: '엄마' })
    const { queryClient } = renderPage()
    fireEvent.click((await screen.findAllByText('그만두기 엄마'))[0])

    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/vehicles'))
    expect(queryClient.getQueryData(['vehicles', 'VEH000000001', 'detail'])).toBeUndefined()
  })

  it('새 기록 버튼의 이름은 동력에 따라', async () => {
    vi.mocked(fetchVehicle).mockResolvedValue({ ...vehicle, powertrain: 'ELECTRIC' })
    renderPage()
    expect((await screen.findAllByRole('button', { name: /충전 기록하기/ })).length).toBeGreaterThan(0)
    expect(screen.getByText('연비 카드 ELECTRIC')).toBeTruthy()
  })

  it('삭제는 확인을 받고 목록으로 간다', async () => {
    vi.mocked(fetchVehicle).mockResolvedValue(vehicle)
    vi.mocked(deleteVehicle).mockResolvedValue(undefined)
    renderPage()

    fireEvent.click((await screen.findAllByRole('button', { name: '차량 삭제' }))[0])
    await answerDialog('차량 삭제')

    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/vehicles'))
    expect(deleteVehicle).toHaveBeenCalledWith('VEH000000001')
  })

  it('삭제를 취소하면 보내지 않고, 실패하면 알린다', async () => {
    vi.mocked(fetchVehicle).mockResolvedValue(vehicle)
    vi.mocked(deleteVehicle).mockRejectedValue(new TypeError('Failed to fetch'))
    renderPage()

    fireEvent.click((await screen.findAllByRole('button', { name: '차량 삭제' }))[0])
    await answerDialog('취소')
    expect(deleteVehicle).not.toHaveBeenCalled()

    fireEvent.click(screen.getAllByRole('button', { name: '차량 삭제' })[0])
    await answerDialog('차량 삭제')
    expect((await screen.findAllByRole('alert'))[0].textContent).toBe('삭제에 실패했습니다.')
  })

  it('없는 차(404)면 찾을 수 없다고', async () => {
    vi.mocked(fetchVehicle).mockRejectedValue(new ApiError(404, '없음', { code: 'VEHICLE_NOT_FOUND' }))
    renderPage()
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('차량을 불러오지 못했습니다.')
    expect(screen.getByRole('alert')).toBeTruthy()
  })

  it('연결 실패도 같은 자리에 기본 문구', async () => {
    vi.mocked(fetchVehicle).mockRejectedValue(new TypeError('Failed to fetch'))
    renderPage()
    expect((await screen.findByRole('alert')).textContent).toBe('차량을 찾을 수 없습니다.')
  })
})

/** 카드 모의가 받은 콜백을 부름 */
function call(card: string, name: string, ...args: unknown[]) {
  act(() => {
    ;(spy.props[card][name] as (...a: unknown[]) => void)(...args)
  })
}

describe('VehicleDetailPage 콜백', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(fetchVehicle).mockReset().mockResolvedValue(vehicle)
    spy.opened.length = 0
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('새 기록 버튼 셋은 그 카드의 새 폼을 열고 카드 머리로 스크롤한다 — 움직임 줄이기면 바로', async () => {
    renderPage()
    await screen.findByText('정비 카드')

    for (const [name, card, section] of [
      ['정비 기록하기', 'maintenance', 'maintenance-section'],
      ['주유 기록하기', 'fuel', 'fuel-section'],
      ['지출 기록하기', 'expense', 'expense-section'],
    ] as const) {
      fireEvent.click(screen.getAllByRole('button', { name: new RegExp(name) })[0])
      expect(spy.opened.at(-1)).toBe(card)
      await waitFor(() =>
        expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(document.getElementById(section)),
      )
    }
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.calls.at(-1)?.[0]).toEqual({ behavior: 'smooth', block: 'start' })

    // 움직임 줄이기
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('reduce'),
      addEventListener() {},
      removeEventListener() {},
    })) as never
    fireEvent.click(screen.getAllByRole('button', { name: /지출 기록하기/ })[0])
    await waitFor(() =>
      expect(vi.mocked(Element.prototype.scrollIntoView).mock.calls.at(-1)?.[0]).toEqual({ behavior: 'auto', block: 'start' }),
    )
  })

  it('주행거리 갱신 응답으로 캐시를 바로 바꾸고 화면이 새 값을 쓴다', async () => {
    const { queryClient } = renderPage()
    await screen.findByText('정비 카드')

    call('odometer', 'onUpdated', { ...vehicle, odometer: 47000, modelYear: null })

    expect(queryClient.getQueryData<VehicleResponse>(['vehicles', 'VEH000000001', 'detail'])?.odometer).toBe(47000)
    expect(await screen.findByText('연식 미상')).toBeTruthy()
    expect(spy.props.fuel.currentOdometer).toBe(47000)
  })

  it('차량 정보 수정 응답도 캐시를 바로 바꾼다', async () => {
    renderPage()
    await screen.findByText('정비 카드')

    call('info', 'onUpdated', { ...vehicle, manufacturer: '기아', modelName: 'K5' })

    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('기아 K5')
  })

  it('주행거리 409 는 그때 값과 함께 들고 있다가 기록이 바뀌면 지운다', async () => {
    renderPage()
    await screen.findByText('정비 카드')

    call('odometer', 'onConflict', '다른 곳에서 바뀜')
    await waitFor(() =>
      expect(spy.props.odometer.conflict).toEqual({ message: '다른 곳에서 바뀜', staleOdometer: 45000 }),
    )
    // 409 면 최신 차량을 다시 받음
    await waitFor(() => expect(fetchVehicle).toHaveBeenCalledTimes(2))

    call('fuel', 'onChanged')
    expect(spy.props.odometer.conflict).toBeNull()

    call('odometer', 'onConflict', '또')
    call('odometer', 'onConflict', null)
    expect(spy.props.odometer.conflict).toBeNull()
  })

  it('시작하기의 빠른 정비를 저장하면 정비 목록을 첫 장·전체 종류로 되돌린다', async () => {
    renderPage()
    await screen.findByText('정비 카드')
    const all = spy.props.maintenance.view

    call('maintenance', 'onViewChange', { page: 3, type: 'ENGINE_OIL' })
    expect(spy.props.maintenance.view).toEqual({ page: 3, type: 'ENGINE_OIL' })
    call('odometer', 'onConflict', '낡음')

    call('gettingStarted', 'onServicesSaved')
    expect(spy.props.maintenance.view).toEqual(all)
    expect(spy.props.odometer.conflict).toBeNull()
  })

  it('받아 둔 차가 있는데 다시 받기가 실패하면 화면은 두고 위에 한 줄', async () => {
    const { queryClient } = renderPage()
    await screen.findByText('정비 카드')

    vi.mocked(fetchVehicle).mockRejectedValue(new TypeError('Failed to fetch'))
    await act(() => queryClient.refetchQueries({ queryKey: ['vehicles', 'VEH000000001', 'detail'] }))

    expect((await screen.findAllByRole('alert'))[0].textContent).toBe('차량을 불러오지 못했습니다.')
    expect(screen.getByText('정비 카드')).toBeTruthy()
  })
})

