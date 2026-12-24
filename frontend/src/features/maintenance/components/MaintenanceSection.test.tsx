import { createRef, useState } from 'react'
import type { Ref } from 'react'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MaintenanceSection } from '@/features/maintenance/components/MaintenanceSection'
import { ALL_MAINTENANCE } from '@/features/maintenance/components/maintenanceView'
import type { MaintenanceView } from '@/features/maintenance/components/maintenanceView'
import type { RecordListHandle } from '@/shared/lib/hooks/useRecordList'
import type { MaintenanceRecordResponse } from '@/features/maintenance/api/types'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'
import { queryKeys } from '@/shared/api/queryKeys'

vi.mock('@/features/maintenance/api/endpoints', () => ({
  fetchRecords: vi.fn(),
  deleteRecord: vi.fn(),
  registerRecord: vi.fn(),
  updateRecord: vi.fn(),
  fetchVehicleServiceTypes: vi.fn(async () => []),
}))

const { fetchRecords, deleteRecord, updateRecord, fetchVehicleServiceTypes } = await import('@/features/maintenance/api/endpoints')

function record(id: string, description: string, serviceDate: string): MaintenanceRecordResponse {
  return {
    id,
    type: 'ENGINE_OIL',
    customTypeId: null,
    customTypeName: null,
    description,
    cost: 50000,
    currency: 'KRW',
    serviceOdometer: 12000,
    serviceDate,
  }
}

function Harness() {
  const [view, setView] = useState(ALL_MAINTENANCE)
  return (
    <MaintenanceSection
      vehicleId="vehicle00001"
      currentOdometer={20000}
      view={view}
      onViewChange={setView}
      onChanged={() => {}}
    />
  )
}

describe('MaintenanceSection', () => {
  // vitest globals 가 꺼져 있어 자동 정리가 없음
  afterEach(cleanup)

  beforeEach(() => {
    // 날짜 칸이 matchMedia 로 휠·네이티브를 고름. jsdom 에 없음
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    vi.mocked(fetchRecords).mockReset().mockResolvedValue({
      items: [record('recordAAAAAA', '첫 번째 메모', '2026-09-01'), record('recordBBBBBB', '두 번째 메모', '2026-08-01')],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    })
  })

  it('폼을 연 채 다른 행의 수정을 누르면 그 행의 값으로 바뀐다', async () => {
    renderWithProviders(<Harness />)

    const rows = await screen.findAllByRole('listitem')
    fireEvent.click(within(rows[0]).getByRole('button', { name: /수정$/ }))
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('첫 번째 메모')

    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '고치던 중' } })
    fireEvent.click(within(rows[1]).getByRole('button', { name: /수정$/ }))

    // 이전 입력이 남으면 다른 기록을 덮어씀
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('두 번째 메모')
  })

  it('행마다 같은 수정·삭제 버튼도 화면 낭독기가 어느 기록인지 구분할 수 있다', async () => {
    renderWithProviders(<Harness />)

    await screen.findAllByRole('listitem')
    expect(screen.getByRole('button', { name: '엔진오일 2026. 9. 1. 수정' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '엔진오일 2026. 8. 1. 삭제' })).toBeTruthy()
  })

  it('다른 행을 지워도 작성 중이던 새 기록 폼은 입력 그대로 남는다', async () => {
    vi.mocked(deleteRecord).mockResolvedValue(undefined)
    renderWithProviders(<Harness />)

    const rows = await screen.findAllByRole('listitem')
    fireEvent.click(screen.getByRole('button', { name: '정비 추가' }))
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '적던 중' } })
    fireEvent.click(within(rows[1]).getByRole('button', { name: /삭제$/ }))
    await answerDialog('삭제')

    await waitFor(() => expect(deleteRecord).toHaveBeenCalledWith('vehicle00001', 'recordBBBBBB'))
    // 삭제 뒤 재조회까지 끝나도 폼과 입력이 남음
    await waitFor(() => expect(fetchRecords).toHaveBeenCalledTimes(2))
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('적던 중')
  })

  it('새 기록을 적던 중 다른 행의 수정을 누르면 묻고, 취소하면 입력이 그대로 남는다', async () => {
    renderWithProviders(<Harness />)

    const rows = await screen.findAllByRole('listitem')
    fireEvent.click(screen.getByRole('button', { name: '정비 추가' }))
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '적던 중' } })
    fireEvent.click(within(rows[0]).getByRole('button', { name: /수정$/ }))

    await answerDialog('취소')
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('적던 중')

    // 버리기를 고르면 그 행의 수정 폼으로
    fireEvent.click(within(rows[0]).getByRole('button', { name: /수정$/ }))
    await answerDialog('입력 버리기')
    await waitFor(() => expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('첫 번째 메모'))
  })

  it('한 행을 지우는 중에 다른 행을 지워도 앞 행의 삭제 버튼은 잠긴 채다', async () => {
    // 두 삭제 모두 응답 대기
    vi.mocked(deleteRecord).mockReturnValue(new Promise(() => {}))
    renderWithProviders(<Harness />)

    const rows = await screen.findAllByRole('listitem')
    fireEvent.click(within(rows[0]).getByRole('button', { name: /삭제$/ }))
    await answerDialog('삭제')
    fireEvent.click(within(rows[1]).getByRole('button', { name: /삭제$/ }))
    await answerDialog('삭제')

    // 풀리면 같은 DELETE 가 두 번 나가 지운 행에 404 문구
    for (const row of rows) {
      await waitFor(() => expect(within(row).getByRole('button', { name: '삭제 중…' })).toHaveProperty('disabled', true))
    }
  })

  it('수정 중인 행을 지우면 그 폼은 닫힌다', async () => {
    vi.mocked(deleteRecord).mockResolvedValue(undefined)
    renderWithProviders(<Harness />)

    const rows = await screen.findAllByRole('listitem')
    fireEvent.click(within(rows[0]).getByRole('button', { name: /수정$/ }))
    fireEvent.click(within(rows[0]).getByRole('button', { name: /삭제$/ }))
    await answerDialog('삭제')

    // 없어진 기록을 고치는 폼이 남으면 저장 때 404
    await waitFor(() => expect(screen.queryByLabelText(/메모/)).toBeNull())
  })

  it('다른 카드가 기록을 만들어 목록을 다시 읽어도 열어 둔 수정 폼은 그대로다', async () => {
    const { queryClient } = renderWithProviders(<Harness />)

    const rows = await screen.findAllByRole('listitem')
    fireEvent.click(within(rows[1]).getByRole('button', { name: /수정$/ }))
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '고치던 중' } })

    // 빠른 정비 저장과 같은 무효화
    await queryClient.invalidateQueries({ queryKey: queryKeys.maintenance('vehicle00001') })

    expect(fetchRecords).toHaveBeenCalledTimes(2)
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모/).value).toBe('고치던 중')
  })

  it('수정 폼을 취소하면 포커스가 그 행의 수정 버튼으로 돌아온다', async () => {
    renderWithProviders(<Harness />)

    const rows = await screen.findAllByRole('listitem')
    const editButton = within(rows[1]).getByRole('button', { name: /수정$/ })
    fireEvent.click(editButton)
    screen.getByLabelText(/메모/).focus()
    fireEvent.click(screen.getByRole('button', { name: '취소' }))

    // 안 돌아오면 페이지 맨 앞에서 다시 Tab 을 눌러 내려와야 함
    expect(document.activeElement).toBe(editButton)
  })

  it('새 기록 폼을 취소하면 포커스가 다시 보이는 추가 버튼으로 간다', async () => {
    renderWithProviders(<Harness />)

    await screen.findAllByRole('listitem')
    fireEvent.click(screen.getByRole('button', { name: '정비 추가' }))
    screen.getByLabelText(/메모/).focus()
    fireEvent.click(screen.getByRole('button', { name: '취소' }))

    expect(document.activeElement).toBe(screen.getByRole('button', { name: '정비 추가' }))
  })

  /** 첫 행을 고쳐 저장. 다시 읽은 쪽은 nextItems */
  async function editFirstRow(nextItems: MaintenanceRecordResponse[]) {
    vi.mocked(updateRecord).mockResolvedValue(record('recordAAAAAA', '고친 메모', '2026-09-01'))
    renderWithProviders(<Harness />)

    const rows = await screen.findAllByRole('listitem')
    fireEvent.click(within(rows[0]).getByRole('button', { name: /수정$/ }))
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '고친 메모' } })
    vi.mocked(fetchRecords).mockResolvedValue({
      items: nextItems,
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(fetchRecords).toHaveBeenCalledTimes(2))
  }

  it('고친 행이 정렬 자리가 바뀌어 지금 쪽에서 빠지면 다른 쪽으로 옮겨졌다고 알린다', async () => {
    await editFirstRow([record('recordBBBBBB', '두 번째 메모', '2026-08-01'), record('recordCCCCCC', '세 번째 메모', '2026-07-01')])

    // 안내가 없으면 저장이 실패했거나 지워진 줄 앎
    expect(await screen.findByText('고친 기록은 순서가 바뀌어 다른 쪽으로 옮겨졌습니다.')).toBeTruthy()
  })

  it('고친 행이 지금 쪽에 남으면 옮겨졌다는 안내가 없다', async () => {
    await editFirstRow([record('recordAAAAAA', '고친 메모', '2026-09-01'), record('recordBBBBBB', '두 번째 메모', '2026-08-01')])

    await screen.findByText('고친 메모')
    expect(screen.queryByText(/다른 쪽으로 옮겨졌습니다/)).toBeNull()
  })

  /** 1쪽은 늘 성공, 2쪽은 처음 한 번 실패 */
  function failSecondPageOnce(firstItems: MaintenanceRecordResponse[]) {
    const firstPage = { items: firstItems, page: 0, size: 1, totalElements: 2, totalPages: 2, hasNext: true }
    let secondPageCalls = 0
    vi.mocked(fetchRecords)
      .mockReset()
      .mockImplementation(async (_vehicleId, page) => {
        if (page === 0) {
          return firstPage
        }
        secondPageCalls += 1
        if (secondPageCalls === 1) {
          throw new TypeError('Failed to fetch')
        }
        return { ...firstPage, items: [record('recordBBBBBB', '둘째 쪽 메모', '2026-08-01')], page: 1, hasNext: false }
      })
  }

  it('지운 뒤 재조회가 실패해도 지운 행은 화면에서 빠진다', async () => {
    vi.mocked(deleteRecord).mockResolvedValue(undefined)
    renderWithProviders(<Harness />)

    await screen.findByText('두 번째 메모')
    vi.mocked(fetchRecords).mockRejectedValue(new TypeError('blocked'))
    fireEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: /삭제$/ }))
    await answerDialog('삭제')

    await waitFor(() => expect(fetchRecords).toHaveBeenCalledTimes(2))
    // 남으면 지우지 못한 줄 알고 다시 누름
    await waitFor(() => expect(screen.queryByText('두 번째 메모')).toBeNull())
    expect(screen.getByText('첫 번째 메모')).toBeTruthy()
  })

  it('정비 종류 필터를 바꾸는 동안 앞 필터의 목록을 새 필터 이름 아래 보이지 않는다', async () => {
    renderWithProviders(<Harness />)
    await screen.findByText('첫 번째 메모')

    // 새 필터의 응답은 아직 오지 않음
    vi.mocked(fetchRecords).mockReturnValue(new Promise(() => {}))
    fireEvent.change(screen.getByLabelText('정비 종류로 거르기'), { target: { value: 'TIRE' } })

    await waitFor(() => expect(screen.queryByText('첫 번째 메모')).toBeNull())
  })

  it('다음 쪽 조회가 실패해도 받아 둔 쪽과 페이지 이동이 남고, 다시 누르면 그 쪽을 다시 읽는다', async () => {
    failSecondPageOnce([record('recordAAAAAA', '첫 쪽 메모', '2026-09-01')])
    renderWithProviders(<Harness />)

    await screen.findByText('첫 쪽 메모')
    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))

    // 오류 문구 아래 1쪽 목록과 페이지 이동이 그대로
    expect((await screen.findByRole('alert')).textContent).toBe('정비 이력을 불러오지 못했습니다.')
    expect(screen.getByText('첫 쪽 메모')).toBeTruthy()
    // 보이는 쪽으로 되돌아가 1쪽을 다시 읽음
    await waitFor(() => expect(vi.mocked(fetchRecords).mock.calls.map((call) => call[1])).toEqual([0, 1, 0]))
    expect(screen.getByRole('alert')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))
    await screen.findByText('둘째 쪽 메모')
    expect(vi.mocked(fetchRecords).mock.calls.map((call) => call[1])).toEqual([0, 1, 0, 1])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('쪽 이동 실패 문구가 떠 있어도 삭제 실패 문구가 함께 보인다', async () => {
    vi.mocked(deleteRecord).mockRejectedValue(new TypeError('Failed to fetch'))
    failSecondPageOnce([record('recordAAAAAA', '첫 쪽 메모', '2026-09-01')])
    renderWithProviders(<Harness />)

    await screen.findByText('첫 쪽 메모')
    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))
    await screen.findByRole('alert')

    fireEvent.click(screen.getByRole('button', { name: /삭제$/ }))
    await answerDialog('삭제')

    // 조회 실패 하나만 보이면 삭제를 시도했는지 알 수 없음
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2))
    expect(screen.getByText('정비 이력을 불러오지 못했습니다.')).toBeTruthy()
  })

  it('쪽 이동이 실패한 뒤 보이는 쪽에서 지우면 그 쪽을 다시 읽는다', async () => {
    vi.mocked(deleteRecord).mockResolvedValue(undefined as never)
    failSecondPageOnce([record('recordAAAAAA', '첫 쪽 메모', '2026-09-01')])
    renderWithProviders(<Harness />)

    await screen.findByText('첫 쪽 메모')
    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))
    await screen.findByRole('alert')
    await waitFor(() => expect(vi.mocked(fetchRecords).mock.calls).toHaveLength(3))

    fireEvent.click(screen.getByRole('button', { name: /삭제$/ }))
    await answerDialog('삭제')

    // 실패한 2쪽이 아니라 보이는 1쪽을 다시 읽음. 2쪽을 읽으면 고르지 않은 쪽으로 넘어감
    await waitFor(() => expect(vi.mocked(fetchRecords).mock.calls).toHaveLength(4))
    expect(vi.mocked(fetchRecords).mock.calls[3][1]).toBe(0)
    expect(screen.queryByText('둘째 쪽 메모')).toBeNull()
  })
})

function listOf(items: MaintenanceRecordResponse[]) {
  return { items, page: 0, size: 10, totalElements: items.length, totalPages: 1, hasNext: false }
}

/** 보기 상태를 밖에서 정하고 바뀐 값을 받아 봄 */
function ViewHarness({
  initial,
  onView,
  sectionRef,
  onChanged = () => {},
}: {
  initial: MaintenanceView
  onView?: (view: MaintenanceView) => void
  sectionRef?: Ref<RecordListHandle>
  onChanged?: () => void
}) {
  const [view, setView] = useState(initial)
  return (
    <MaintenanceSection
      ref={sectionRef}
      vehicleId="vehicle00001"
      currentOdometer={20000}
      view={view}
      onViewChange={(next) => {
        setView((current) => {
          const value = typeof next === 'function' ? next(current) : next
          onView?.(value)
          return value
        })
      }}
      onChanged={onChanged}
    />
  )
}

describe('MaintenanceSection 세부', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
    vi.mocked(fetchRecords).mockReset().mockResolvedValue(listOf([record('recordAAAAAA', '메모', '2026-09-01')]))
    vi.mocked(fetchVehicleServiceTypes).mockReset().mockResolvedValue([
      { id: 'customAAAAAA', name: '블랙박스 점검', intervalKm: null, intervalMonths: 12 },
    ])
    vi.mocked(deleteRecord).mockReset().mockResolvedValue(undefined)
    vi.mocked(updateRecord).mockReset()
  })

  it('기록이 없으면 전체·기본 종류·만든 종류마다 맞는 안내', async () => {
    vi.mocked(fetchRecords).mockResolvedValue(listOf([]))
    renderWithProviders(<ViewHarness initial={ALL_MAINTENANCE} />)
    expect(await screen.findByText(/아직 정비 이력이 없습니다|정비 이력이 없습니다/)).toBeTruthy()
    cleanup()

    renderWithProviders(<ViewHarness initial={{ page: 0, filter: 'TIRE' }} />)
    expect(await screen.findByText(/^타이어.*이력이 없습니다/)).toBeTruthy()
    cleanup()

    renderWithProviders(<ViewHarness initial={{ page: 0, filter: 'custom:customAAAAAA' }} />)
    expect(await screen.findByText(/^블랙박스 점검 이력이 없습니다/)).toBeTruthy()
  })

  it('거르기 목록에 만든 종류가 붙고, 고르면 첫 쪽부터 그 종류로 묻는다', async () => {
    const onView = vi.fn()
    renderWithProviders(<ViewHarness initial={{ page: 2, filter: null }} onView={onView} />)

    const select = await screen.findByLabelText('정비 종류로 거르기')
    await screen.findByRole('option', { name: '블랙박스 점검' })
    fireEvent.change(select, { target: { value: 'custom:customAAAAAA' } })
    expect(onView).toHaveBeenLastCalledWith({ page: 0, filter: 'custom:customAAAAAA' })
    await waitFor(() => expect(fetchRecords).toHaveBeenLastCalledWith('vehicle00001', 0, 'custom:customAAAAAA'))

    fireEvent.change(select, { target: { value: '' } })
    expect(onView).toHaveBeenLastCalledWith({ page: 0, filter: null })
  })

  it('지운 만든 종류로 거르던 중이면 그 값이 내 종류 칸으로 남는다', async () => {
    vi.mocked(fetchVehicleServiceTypes).mockResolvedValue([])
    vi.mocked(fetchRecords).mockResolvedValue(listOf([]))
    renderWithProviders(<ViewHarness initial={{ page: 0, filter: 'custom:goneAAAAAAAA' }} />)

    expect(await screen.findByRole('option', { name: '내 종류' })).toBeTruthy()
    expect(screen.getByLabelText<HTMLSelectElement>('정비 종류로 거르기').value).toBe('custom:goneAAAAAAAA')
  })

  it('만든 종류를 못 읽어도 기본 종류로 거른다', async () => {
    vi.mocked(fetchVehicleServiceTypes).mockRejectedValue(new Error('down'))
    renderWithProviders(<ViewHarness initial={ALL_MAINTENANCE} />)

    await screen.findByRole('listitem')
    expect(screen.queryByRole('option', { name: '블랙박스 점검' })).toBeNull()
    expect(screen.getByRole('option', { name: '엔진오일' })).toBeTruthy()
  })

  it('거르던 종류와 다른 종류로 저장하면 거르기를 푼다', async () => {
    vi.mocked(updateRecord).mockResolvedValue(record('recordAAAAAA', '고침', '2026-09-01'))
    const onView = vi.fn()
    renderWithProviders(<ViewHarness initial={{ page: 0, filter: 'TIRE' }} onView={onView} />)

    const row = await screen.findByRole('listitem')
    fireEvent.click(within(row).getByRole('button', { name: /수정$/ }))
    fireEvent.change(screen.getByLabelText(/메모|설명/), { target: { value: '고침' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() => expect(onView).toHaveBeenCalledWith(ALL_MAINTENANCE))
  })

  it('같은 종류로 저장하면 거르기를 둔다', async () => {
    vi.mocked(updateRecord).mockResolvedValue(record('recordAAAAAA', '고침', '2026-09-01'))
    const onView = vi.fn()
    renderWithProviders(<ViewHarness initial={{ page: 0, filter: 'ENGINE_OIL' }} onView={onView} />)

    const row = await screen.findByRole('listitem')
    fireEvent.click(within(row).getByRole('button', { name: /수정$/ }))
    fireEvent.change(screen.getByLabelText(/메모|설명/), { target: { value: '고침' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() => expect(updateRecord).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('button', { name: '저장' })).toBeNull())
    expect(onView).not.toHaveBeenCalledWith(ALL_MAINTENANCE)
  })

  it('바깥 버튼(ref)은 닫혀 있을 때만 새 폼을 연다', async () => {
    const ref = createRef<RecordListHandle>()
    renderWithProviders(<ViewHarness initial={ALL_MAINTENANCE} sectionRef={ref} />)

    const row = await screen.findByRole('listitem')
    fireEvent.click(within(row).getByRole('button', { name: /수정$/ }))
    act(() => ref.current?.openNew())
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모|설명/).value).toBe('메모')

    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    act(() => ref.current?.openNew())
    expect(screen.getByLabelText<HTMLTextAreaElement>(/메모|설명/).value).toBe('')
  })

  it('지우면 부모에 알리고, 못 읽으면 불러오기 실패 문구', async () => {
    const onChanged = vi.fn()
    renderWithProviders(<ViewHarness initial={ALL_MAINTENANCE} onChanged={onChanged} />)

    const row = await screen.findByRole('listitem')
    fireEvent.click(within(row).getByRole('button', { name: /삭제$/ }))
    await answerDialog('삭제')
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(deleteRecord).toHaveBeenCalledWith('vehicle00001', 'recordAAAAAA')
    cleanup()

    vi.mocked(fetchRecords).mockRejectedValue(new Error('down'))
    renderWithProviders(<ViewHarness initial={ALL_MAINTENANCE} />)
    expect(await screen.findByText('정비 이력을 불러오지 못했습니다.')).toBeTruthy()
  })

  it('만든 종류 기록은 그 이름으로, 모르는 주행거리·비용·빈 설명은 줄째 뺀다', async () => {
    vi.mocked(fetchRecords).mockResolvedValue(
      listOf([
        {
          ...record('recordAAAAAA', '', '2026-09-01'),
          type: 'OTHER',
          customTypeId: 'customAAAAAA',
          customTypeName: '블랙박스 점검',
          cost: null,
          serviceOdometer: null,
        },
        { ...record('recordBBBBBB', '설명', '2026-08-01'), cost: null },
      ]),
    )
    renderWithProviders(<ViewHarness initial={ALL_MAINTENANCE} />)

    const rows = await screen.findAllByRole('listitem')
    expect(rows[0].textContent).toContain('블랙박스 점검')
    expect(rows[0].textContent).not.toContain('km')
    expect(rows[0].querySelectorAll('p')).toHaveLength(0)
    expect(rows[1].textContent).toContain('12,000km')
    expect(rows[1].textContent).not.toContain('원')
    expect(within(rows[0]).getByRole('button', { name: /블랙박스 점검.*수정$/ })).toBeTruthy()
  })

  it('뒤쪽 쪽에서 접으면 첫 쪽으로 돌아온다 — 접은 목록은 늘 최근 기록', async () => {
    vi.mocked(fetchRecords).mockImplementation(async (_vehicleId: string, pageNo: number) => ({
      items: [record(`recordAAAAA${pageNo}`, `쪽${pageNo}`, '2026-09-01')],
      page: pageNo,
      size: 10,
      totalElements: 11,
      totalPages: 2,
      hasNext: pageNo === 0,
    }))
    renderWithProviders(<Harness />)

    await screen.findByText('쪽0')
    fireEvent.click(screen.getByRole('button', { name: '전체 11건 보기' }))
    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))
    await screen.findByText('쪽1')

    fireEvent.click(screen.getByRole('button', { name: '접기' }))
    expect(await screen.findByText('쪽0')).toBeTruthy()
    expect(screen.queryByText('쪽1')).toBeNull()
  })
})
