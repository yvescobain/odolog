import { createRef } from 'react'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ExpenseResponse } from '@/features/expenses/api/types'
import { ExpenseSection } from '@/features/expenses/components/ExpenseSection'
import type { PageResponse } from '@/shared/api/types'
import type { RecordListHandle } from '@/shared/lib/hooks/useRecordList'
import { createFormatter } from '@/shared/lib/format'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

const f = createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' })

vi.mock('@/features/expenses/api/endpoints', () => ({
  fetchExpenses: vi.fn(),
  deleteExpense: vi.fn(),
  registerExpense: vi.fn(),
  updateExpense: vi.fn(),
}))
vi.mock('@/features/photos/api/endpoints', () => ({ fetchPhotos: vi.fn() }))
const { fetchExpenses, deleteExpense } = await import('@/features/expenses/api/endpoints')
const { fetchPhotos } = await import('@/features/photos/api/endpoints')

function expense(partial: Partial<ExpenseResponse> = {}): ExpenseResponse {
  return {
    id: 'EXP000000001',
    category: 'INSURANCE',
    amount: 900000,
    currency: 'KRW',
    expenseDate: '2026-03-01',
    memo: null,
    ...partial,
  }
}

function page(items: ExpenseResponse[], pageNo = 0, totalPages = 1): PageResponse<ExpenseResponse> {
  return { items, page: pageNo, size: 10, totalElements: totalPages * 10, totalPages, hasNext: pageNo < totalPages - 1 }
}

describe('ExpenseSection', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(fetchExpenses).mockReset()
    vi.mocked(deleteExpense).mockReset()
    vi.mocked(fetchPhotos).mockReset().mockResolvedValue([])
  })

  it('비었으면 안내 문구', async () => {
    vi.mocked(fetchExpenses).mockResolvedValue({ ...page([]), totalElements: 0, totalPages: 0 })
    renderWithProviders(<ExpenseSection vehicleId="V1" />)
    expect(await screen.findByText(/아직 적은 지출이 없습니다/)).toBeTruthy()
  })

  it('행마다 종류·날짜·금액(그 기록의 통화)·메모', async () => {
    vi.mocked(fetchExpenses).mockResolvedValue(
      page([expense({ memo: '다이렉트' }), expense({ id: 'EXP000000002', category: 'TOLL', amount: 1250, currency: 'USD', memo: '' })]),
    )
    renderWithProviders(<ExpenseSection vehicleId="V1" />)

    expect(await screen.findByText('보험')).toBeTruthy()
    expect(screen.getByText('통행료')).toBeTruthy()
    expect(screen.getByText(f.money(900000, 'KRW'))).toBeTruthy()
    expect(screen.getByText(f.money(1250, 'USD'))).toBeTruthy()
    expect(f.money(1250, 'USD')).toContain('12.50')
    expect(screen.getByText('다이렉트')).toBeTruthy()
  })

  it('사진이 붙은 행에만 사진 수 표시', async () => {
    vi.mocked(fetchExpenses).mockResolvedValue(page([expense(), expense({ id: 'EXP000000002' })]))
    vi.mocked(fetchPhotos).mockResolvedValue([
      { id: 'P1', recordId: 'EXP000000001' },
      { id: 'P2', recordId: 'EXP000000001' },
    ] as never)
    renderWithProviders(<ExpenseSection vehicleId="V1" />)

    expect(await screen.findByLabelText('사진 2장')).toBeTruthy()
    expect(screen.getAllByLabelText(/^사진 \d+장$/)).toHaveLength(1)
  })

  it('지우기는 확인을 받고, 지운 뒤 목록과 사진 목록을 다시 읽는다', async () => {
    vi.mocked(fetchExpenses).mockResolvedValue(page([expense()]))
    vi.mocked(deleteExpense).mockResolvedValue(undefined)
    renderWithProviders(<ExpenseSection vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '보험 2026. 3. 1. 삭제' }))
    await answerDialog('삭제')

    await waitFor(() => expect(deleteExpense).toHaveBeenCalledWith('V1', 'EXP000000001'))
    await waitFor(() => expect(fetchPhotos).toHaveBeenCalledTimes(2))
    expect(vi.mocked(fetchExpenses).mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('지우기가 실패하면 알리고 행은 남는다', async () => {
    vi.mocked(fetchExpenses).mockResolvedValue(page([expense()]))
    vi.mocked(deleteExpense).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<ExpenseSection vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '보험 2026. 3. 1. 삭제' }))
    await answerDialog('삭제')

    expect((await screen.findByRole('alert')).textContent).toBe('삭제에 실패했습니다.')
    expect(screen.getByText('보험')).toBeTruthy()
  })

  it('밖의 기록하기 버튼(openNew)이 새 지출 폼을 연다, 다른 행을 고치는 중이면 열지 않는다', async () => {
    vi.mocked(fetchExpenses).mockResolvedValue(page([expense({ memo: '고치는 중' })]))
    const ref = createRef<RecordListHandle>()
    renderWithProviders(<ExpenseSection vehicleId="V1" ref={ref} />)

    fireEvent.click(await screen.findByRole('button', { name: '보험 2026. 3. 1. 수정' }))
    const memo = screen.getByLabelText('메모') as HTMLInputElement
    expect(memo.value).toBe('고치는 중')

    act(() => ref.current?.openNew())
    expect((screen.getByLabelText('메모') as HTMLInputElement).value).toBe('고치는 중')

    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    act(() => ref.current?.openNew())
    expect((screen.getByLabelText('메모') as HTMLInputElement).value).toBe('')
  })

  it('펼친 뒤 쪽을 넘기면 그 쪽을 묻고, 접으면 첫 쪽으로 돌아온다', async () => {
    vi.mocked(fetchExpenses).mockImplementation(async (_v: string, pageNo: number) =>
      page([expense({ id: `EXP00000000${pageNo}`, memo: `쪽${pageNo}` })], pageNo, 2),
    )
    renderWithProviders(<ExpenseSection vehicleId="V1" />)
    await screen.findByText('쪽0')

    expect(screen.queryByRole('button', { name: '다음 페이지' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '전체 20건 보기' }))
    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))
    expect(await screen.findByText('쪽1')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '접기' }))
    expect(await screen.findByText('쪽0')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '다음 페이지' })).toBeNull()
  })

  it('목록을 못 받으면 오류 문구', async () => {
    vi.mocked(fetchExpenses).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<ExpenseSection vehicleId="V1" />)
    expect((await screen.findByRole('alert')).textContent).toBe('지출 기록을 불러오지 못했습니다.')
  })
})

describe('ExpenseSection 세부', () => {
  afterEach(cleanup)
  beforeEach(async () => {
    vi.mocked(fetchExpenses).mockReset()
    vi.mocked(deleteExpense).mockReset()
    vi.mocked(fetchPhotos).mockReset().mockResolvedValue([])
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('지우는 동안 그 행의 버튼은 삭제 중으로 읽히고 잠긴다', async () => {
    vi.mocked(fetchExpenses).mockResolvedValue(page([expense()]))
    vi.mocked(deleteExpense).mockReturnValue(new Promise(() => {}))
    renderWithProviders(<ExpenseSection vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: /보험.*삭제$/ }))
    await answerDialog('삭제')

    const deleting = await screen.findByRole('button', { name: '삭제 중…' })
    expect(deleting).toHaveProperty('disabled', true)
  })

  it('새 지출을 저장하면 폼을 닫고 첫 쪽을 다시 읽는다', async () => {
    const { registerExpense } = await import('@/features/expenses/api/endpoints')
    vi.mocked(registerExpense).mockResolvedValue(expense())
    vi.mocked(fetchExpenses).mockResolvedValue(page([expense()]))
    renderWithProviders(<ExpenseSection vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: '지출 추가' }))
    fireEvent.change(screen.getByLabelText(/금액/), { target: { value: '5000' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(screen.queryByLabelText(/금액/)).toBeNull())
    await waitFor(() => expect(vi.mocked(fetchExpenses).mock.calls.length).toBeGreaterThanOrEqual(2))
  })

  it('고친 지출이 날짜가 바뀌어 지금 쪽에서 빠지면 옮겨졌다고 알린다', async () => {
    const { updateExpense } = await import('@/features/expenses/api/endpoints')
    vi.mocked(updateExpense).mockResolvedValue(expense({ expenseDate: '2020-01-01' }))
    vi.mocked(fetchExpenses).mockResolvedValueOnce(page([expense()]))
    vi.mocked(fetchExpenses).mockResolvedValue(page([expense({ id: 'EXP000000009' })]))
    renderWithProviders(<ExpenseSection vehicleId="V1" />)

    fireEvent.click(await screen.findByRole('button', { name: /보험.*수정$/ }))
    fireEvent.change(screen.getByLabelText('날짜'), { target: { value: '2020-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    expect(await screen.findByText('고친 기록은 순서가 바뀌어 다른 쪽으로 옮겨졌습니다.')).toBeTruthy()
  })
})
