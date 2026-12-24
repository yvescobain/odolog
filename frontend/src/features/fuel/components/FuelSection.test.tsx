import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { createRef } from 'react'
import type { Ref } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FuelSection } from '@/features/fuel/components/FuelSection'
import type { FuelRecordResponse } from '@/features/fuel/api/types'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'
import type { RecordListHandle } from '@/shared/lib/hooks/useRecordList'

vi.mock('@/features/fuel/api/endpoints', () => ({
  fetchFuelRecords: vi.fn(),
  deleteFuelRecord: vi.fn(),
  registerFuelRecord: vi.fn(),
  updateFuelRecord: vi.fn(),
}))

const { fetchFuelRecords, deleteFuelRecord, registerFuelRecord, updateFuelRecord } = await import('@/features/fuel/api/endpoints')

function record(id: string, odometer: number, memo: string): FuelRecordResponse {
  return {
    id,
    fueledAt: '2026-09-01',
    odometer,
    energy: 'FUEL',
    fuelType: null,
    liters: 30,
    kwh: null,
    totalCost: 50000,
    currency: 'KRW',
    memo,
    resetPoint: false,
    fullTank: true,
    litersUse: 'CLOSING',
    efficiencyGap: null,
    pricePerLiter: 1667,
    distance: 500,
    efficiency: 16.67,
    efficiencySuspicious: false,
    missingRecordSuspected: false,
    dateBeforePrevious: false,
  }
}

describe('FuelSection', () => {
  // vitest globals 가 꺼져 있어 자동 정리가 없음
  afterEach(cleanup)

  beforeEach(() => {
    // 날짜 칸이 matchMedia 로 휠·네이티브를 고름. jsdom 에 없음
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    vi.mocked(fetchFuelRecords).mockReset().mockResolvedValue({
      items: [record('fuelAAAAAAAA', 46000, '첫 번째 메모'), record('fuelBBBBBBBB', 45500, '두 번째 메모')],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    })
  })

  it('폼을 연 채 다른 행의 수정을 누르면 그 행의 값으로 바뀐다', async () => {
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    fireEvent.click(within(rows[0]).getByRole('button', { name: /수정$/ }))
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('첫 번째 메모')

    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '고치던 중' } })
    fireEvent.click(within(rows[1]).getByRole('button', { name: /수정$/ }))

    // 이전 입력이 남으면 다른 기록을 덮어씀
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('두 번째 메모')
  })

  it('덜 채운 주유 행은 서버가 알린 구간대로 안내한다', async () => {
    const partial = { fullTank: false, distance: null, efficiency: null }
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        { ...record('fuelAAAAAAAA', 46000, '다음에 합산'), ...partial, litersUse: 'NEXT' },
        // 출발 주행거리에서 더 넣은 양. 어느 구간에도 안 들어감
        { ...record('fuelBBBBBBBB', 45500, '출발 전'), ...partial, litersUse: 'NONE' },
      ],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    expect(rows[0].textContent).toContain('다음 가득 주유의 연비에 합산')
    expect(rows[1].textContent).not.toContain('다음 가득 주유의 연비에 합산')
    expect(rows[1].textContent).toContain('연비 계산 안 됨')
  })

  it('덜 채운 주유가 연비 기준점이면 그 행에 기준점이라고 밝힌다', async () => {
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        record('fuelAAAAAAAA', 46000, '가득'),
        {
          ...record('fuelBBBBBBBB', 45500, '초기화한 주유'),
          fullTank: false,
          resetPoint: true,
          distance: null,
          efficiency: null,
          litersUse: 'NONE',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    // 덜 채움 문구만 보이면 어디서 초기화했는지 목록에서 사라짐
    expect(rows[1].textContent).toContain('연비 기준점')
    expect(rows[1].textContent).toContain('다음 가득 주유부터 계산')
  })

  it('연비가 빠진 이유가 주유량을 모르는 것이면 앞 주유 탓으로 말하지 않는다', async () => {
    const gap = { distance: 500, efficiency: null }
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        { ...record('fuelAAAAAAAA', 46000, '양 모름'), ...gap, efficiencyGap: 'LITERS_UNKNOWN' },
        { ...record('fuelBBBBBBBB', 45500, '앞이 덜 채움'), ...gap, efficiencyGap: 'START_NOT_FULL' },
      ],
      page: 0,
      size: 10,
      totalElements: 3,
      totalPages: 1,
      hasNext: true,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    expect(rows[0].textContent).toContain('구간에 주유량을 모르는 기록이 있어')
    expect(rows[0].textContent).not.toContain('앞 주유를 가득 채웠는지 몰라')
    expect(rows[1].textContent).toContain('앞 주유를 가득 채웠는지 몰라')
  })

  it('직전 기록과 주행거리가 같아도 서버가 알린 연비 누락 이유를 보여 준다', async () => {
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        { ...record('fuelAAAAAAAA', 46000, '같은 주행거리'), distance: null, efficiency: null, efficiencyGap: 'LITERS_UNKNOWN' },
        record('fuelBBBBBBBB', 46000, '앞'),
      ],
      page: 0,
      size: 10,
      totalElements: 3,
      totalPages: 1,
      hasNext: true,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="COMBUSTION" currentOdometer={46000} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    expect(rows[0].textContent).toContain('구간에 주유량을 모르는 기록이 있어')
    expect(rows[0].textContent).not.toContain('직전 기록과 같은 주행거리')
  })

  it('플러그인은 주유·충전이 섞여도 에너지마다 첫 기록을 기준 기록으로 밝힌다', async () => {
    const first = { distance: null, efficiency: null, litersUse: 'NONE' as const, pricePerLiter: null }
    const charge = { energy: 'ELECTRIC' as const, liters: null, kwh: 8.5 }
    vi.mocked(fetchFuelRecords).mockResolvedValue({
      items: [
        { ...record('fuelAAAAAAAA', 20900, '두 번째 주유'), litersUse: 'CLOSING' },
        { ...record('fuelBBBBBBBB', 20500, '첫 충전'), ...first, ...charge },
        { ...record('fuelCCCCCCCC', 20300, '첫 주유'), ...first },
      ],
      page: 0,
      size: 10,
      totalElements: 3,
      totalPages: 1,
      hasNext: false,
    })
    renderWithProviders(<FuelSection vehicleId="vehicle00001" powertrain="PLUG_IN_HYBRID" currentOdometer={20900} onChanged={() => {}} />)

    const rows = await screen.findAllByRole('listitem')
    expect(rows[1].textContent).toContain('기준 기록')
    expect(rows[1].textContent).not.toContain('같은 주행거리')
    expect(rows[2].textContent).toContain('기준 기록')
  })
})

function page(items: FuelRecordResponse[], extra: Partial<{ hasNext: boolean; totalPages: number; page: number; totalElements: number }> = {}) {
  return { items, page: 0, size: 10, totalElements: items.length, totalPages: 1, hasNext: false, ...extra }
}

function renderSection(powertrain: 'COMBUSTION' | 'ELECTRIC' | 'PLUG_IN_HYBRID' = 'COMBUSTION', ref?: Ref<RecordListHandle>) {
  const onChanged = vi.fn()
  const result = renderWithProviders(
    <FuelSection vehicleId="vehicle00001" powertrain={powertrain} currentOdometer={46000} onChanged={onChanged} ref={ref} />,
  )
  return { onChanged, ...result }
}

describe('FuelSection 세부', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    vi.mocked(fetchFuelRecords).mockReset().mockResolvedValue(page([record('fuelAAAAAAAA', 46000, '메모')]))
    vi.mocked(deleteFuelRecord).mockReset().mockResolvedValue(undefined)
    vi.mocked(registerFuelRecord).mockReset()
  })

  it('처음 받는 동안은 자리만, 기록이 없으면 동력에 맞는 안내', async () => {
    vi.mocked(fetchFuelRecords).mockReturnValue(new Promise(() => {}))
    renderSection()
    expect(screen.getByRole('heading', { name: '주유 기록' })).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
    cleanup()

    vi.mocked(fetchFuelRecords).mockResolvedValue(page([]))
    renderSection()
    expect(await screen.findByText(/아직 주유 기록이 없습니다/)).toBeTruthy()
    cleanup()

    renderSection('ELECTRIC')
    expect(await screen.findByText(/아직 충전 기록이 없습니다/)).toBeTruthy()
    expect(screen.getByRole('button', { name: '충전 추가' })).toBeTruthy()
  })

  it('조회가 실패하면 오류만 — 기록 없음이라고 말하지 않는다', async () => {
    vi.mocked(fetchFuelRecords).mockRejectedValue(new Error('down'))
    renderSection()

    expect(await screen.findByText('주유 기록을 불러오지 못했습니다.')).toBeTruthy()
    expect(screen.queryByText(/아직 주유 기록이 없습니다/)).toBeNull()
  })

  it('지우면 확인 뒤 지우고 부모에 알린다. 충전차는 충전 문구로 묻는다', async () => {
    const { onChanged } = renderSection('ELECTRIC')

    const row = await screen.findByRole('listitem')
    fireEvent.click(within(row).getByRole('button', { name: /삭제$/ }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('충전')
    await answerDialog('삭제')

    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(deleteFuelRecord).toHaveBeenCalledWith('vehicle00001', 'fuelAAAAAAAA')
  })

  it('삭제가 실패하면 동작 실패 문구', async () => {
    vi.mocked(deleteFuelRecord).mockRejectedValue(new Error('down'))
    renderSection()

    const row = await screen.findByRole('listitem')
    fireEvent.click(within(row).getByRole('button', { name: /삭제$/ }))
    await answerDialog('삭제')

    expect(await screen.findByText('삭제에 실패했습니다.')).toBeTruthy()
  })

  it('바깥 버튼(ref)은 닫혀 있을 때만 새 폼을 연다 — 고치던 폼을 지킨다', async () => {
    const ref = createRef<RecordListHandle>()
    renderSection('COMBUSTION', ref)

    const row = await screen.findByRole('listitem')
    fireEvent.click(within(row).getByRole('button', { name: /수정$/ }))
    act(() => ref.current?.openNew())
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('메모')

    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.queryByLabelText(/메모/)).toBeNull()
    act(() => ref.current?.openNew())
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('')
    // 폼이 열리면 추가 버튼은 숨음
    expect(screen.queryByRole('button', { name: '주유 추가' })).toBeNull()
  })

  it('새 기록을 저장하면 폼을 닫고 부모에 알린다', async () => {
    vi.mocked(registerFuelRecord).mockResolvedValue(record('fuelNEWNEWNEW', 46500, ''))
    const { onChanged } = renderSection()

    fireEvent.click(await screen.findByRole('button', { name: '주유 추가' }))
    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '46500' } })
    fireEvent.change(screen.getByLabelText(/주유량/), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText(/KRW/), { target: { value: '50000' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    await vi.waitFor(() => expect(screen.queryByLabelText(/메모/)).toBeNull())
  })

  it('행 문구: 직전 합산·주유량 없음·가득 기준점·확인 필요·기록 빠짐·날짜 역순·빈 메모', async () => {
    const none = { distance: null, efficiency: null }
    vi.mocked(fetchFuelRecords).mockResolvedValue(
      page(
        [
          { ...record('fuelAAAAAAAA', 46000, '수상함'), efficiencySuspicious: true, missingRecordSuspected: true },
          { ...record('fuelBBBBBBBB', 45900, ''), ...none, fullTank: false, litersUse: 'PREVIOUS' },
          { ...record('fuelCCCCCCCC', 45800, '양 모름'), liters: null, efficiency: null, totalCost: null },
          { ...record('fuelDDDDDDDD', 45700, '초기화'), ...none, resetPoint: true },
          { ...record('fuelEEEEEEEE', 45600, '같은 자리'), ...none, litersUse: 'PREVIOUS' },
          { ...record('fuelFFFFFFFF', 45500, '날짜 역순'), dateBeforePrevious: true },
        ],
        { hasNext: true, totalPages: 2, totalElements: 12 },
      ),
    )
    renderSection()

    // 접힌 처음엔 최근 3건. 문구는 펼쳐서 전부
    expect(await screen.findAllByRole('listitem')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: '전체 12건 보기' }))
    const rows = await screen.findAllByRole('listitem')
    expect(rows[0].textContent).toContain('확인 필요')
    expect(rows[0].textContent).toContain('기록 빠짐?')
    expect(rows[0].textContent).toContain('+500km')
    expect(rows[1].textContent).toContain('주유량은 직전 기록 연비에 합산')
    expect(rows[1].textContent).not.toContain('+')
    expect(rows[1].querySelector('.truncate')).toBeNull()
    expect(rows[2].textContent).toContain('주유량 없음')
    expect(rows[2].textContent).not.toContain('원')
    expect(rows[3].textContent).toContain('연비 기준점')
    expect(rows[3].textContent).toContain('다음 주유부터 계산')
    expect(rows[4].textContent).toContain('직전 기록과 같은 주행거리')
    expect(rows[4].textContent).toContain('주유량은 직전 기록 연비에 합산')
    expect(rows[5].textContent).toContain('날짜가 더 이릅니다')
    // 뒤 쪽이 있으면 이 쪽의 마지막 행은 첫 기록이 아님
    expect(rows[4].textContent).not.toContain('기준 기록')
  })

  it('충전 행은 전비·kWh 로', async () => {
    vi.mocked(fetchFuelRecords).mockResolvedValue(
      page([{ ...record('fuelAAAAAAAA', 46000, ''), energy: 'ELECTRIC', liters: null, kwh: 42.5, efficiency: 6.2 }]),
    )
    renderSection('ELECTRIC')

    const row = await screen.findByRole('listitem')
    expect(row.textContent).toContain('42.5')
    expect(row.textContent).toContain('kWh')
    expect(row.textContent).toContain('6.2')
  })

  it('쪽을 넘기면 그 쪽을 받아 온다', async () => {
    vi.mocked(fetchFuelRecords).mockResolvedValue(
      page([record('fuelAAAAAAAA', 46000, '')], { hasNext: true, totalPages: 2, totalElements: 11 }),
    )
    renderSection()

    await screen.findByRole('listitem')
    fireEvent.click(screen.getByRole('button', { name: '전체 11건 보기' }))
    fireEvent.click(screen.getByRole('button', { name: /다음/ }))

    await vi.waitFor(() => expect(fetchFuelRecords).toHaveBeenCalledWith('vehicle00001', 1))
  })

  it('고친 기록이 정렬 자리가 바뀌어 지금 쪽에서 빠지면 옮겨졌다고 알린다', async () => {
    vi.mocked(updateFuelRecord).mockResolvedValue(record('fuelAAAAAAAA', 1000, '옮김'))
    vi.mocked(fetchFuelRecords).mockResolvedValueOnce(page([record('fuelAAAAAAAA', 46000, '메모')]))
    vi.mocked(fetchFuelRecords).mockResolvedValue(page([record('fuelZZZZZZZZ', 46000, '다른 기록')]))
    renderSection()

    const row = await screen.findByRole('listitem')
    fireEvent.click(within(row).getByRole('button', { name: /수정$/ }))
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '옮김' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    expect(await screen.findByText('고친 기록은 순서가 바뀌어 다른 쪽으로 옮겨졌습니다.')).toBeTruthy()
  })

  it('뒤쪽 쪽에서 접으면 첫 쪽으로 돌아온다 — 접은 목록은 늘 최근 기록', async () => {
    vi.mocked(fetchFuelRecords).mockImplementation(async (_vehicleId: string, pageNo: number) => ({
      items: [record(`fuelAAAAAAA${pageNo}`, 46000 - pageNo, `쪽${pageNo}`)],
      page: pageNo,
      size: 10,
      totalElements: 11,
      totalPages: 2,
      hasNext: pageNo === 0,
    }))
    renderSection()

    await screen.findByText('쪽0')
    fireEvent.click(screen.getByRole('button', { name: '전체 11건 보기' }))
    fireEvent.click(screen.getByRole('button', { name: /다음/ }))
    await screen.findByText('쪽1')

    fireEvent.click(screen.getByRole('button', { name: '접기' }))
    expect(await screen.findByText('쪽0')).toBeTruthy()
    expect(screen.queryByText('쪽1')).toBeNull()
  })
})
