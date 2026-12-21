import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AccountRestoreResult } from '@/features/account/api/types'
import { RestoreForm } from '@/features/account/components/RestoreForm'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/account/api/endpoints', () => ({ restoreAccount: vi.fn() }))
const { restoreAccount } = await import('@/features/account/api/endpoints')

function result(partial: Partial<AccountRestoreResult> = {}): AccountRestoreResult {
  return {
    addedVehicles: 0,
    addedMaintenanceRecords: 0,
    addedFuelRecords: 0,
    mergedVehicles: 0,
    skippedRecords: 0,
    addedServiceIntervals: 0,
    addedExpenses: 0,
    addedRenewals: 0,
    addedServiceTypes: 0,
    ...partial,
  }
}

function choose(content: string, size?: number) {
  const file = new File([content], 'odolog.json', { type: 'application/json' })
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size })
  const input = document.querySelector('input[type=file]') as HTMLInputElement
  fireEvent.change(input, { target: { files: [file] } })
}

describe('RestoreForm', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(restoreAccount).mockReset()
  })

  it('차량·만든 종류만 보내고, 넣은 수(종류별, 0건인 종류는 빼고)와 건너뛴 수를 알린 뒤 차량 캐시를 버린다', async () => {
    vi.mocked(restoreAccount).mockResolvedValue(
      result({ addedVehicles: 1, addedMaintenanceRecords: 2, addedFuelRecords: 3, addedExpenses: 1, skippedRecords: 4 }),
    )
    const { queryClient } = renderWithProviders(<RestoreForm />)
    queryClient.setQueryData(['vehicles', 'V1'], 'stale')

    choose(JSON.stringify({ user: { email: 'x' }, vehicles: [{ plateNumber: '1' }], customServiceTypes: [] }))

    expect(await screen.findByText(/차량 1대와 기록 6건\(정비 2건 · 주유·충전 3건 · 지출 1건\)을 넣었습니다\. 이미 같은 기록이 있어 4건은 건너뛰었습니다\./)).toBeTruthy()
    expect(restoreAccount).toHaveBeenCalledWith({ vehicles: [{ plateNumber: '1' }], customServiceTypes: [] })
    expect(queryClient.getQueryData(['vehicles', 'V1'])).toBeUndefined()
  })

  it('옛 파일처럼 만든 종류가 없으면 그 칸을 보내지 않는다', async () => {
    vi.mocked(restoreAccount).mockResolvedValue(result())
    renderWithProviders(<RestoreForm />)

    choose(JSON.stringify({ vehicles: [], customServiceTypes: 'nope' }))

    await waitFor(() => expect(restoreAccount).toHaveBeenCalledWith({ vehicles: [], customServiceTypes: undefined }))
  })

  it('새 기록이 없으면 0건 대신 없다고, 주기만 되살렸으면 그렇게', async () => {
    vi.mocked(restoreAccount).mockResolvedValueOnce(result())
    renderWithProviders(<RestoreForm />)
    choose(JSON.stringify({ vehicles: [] }))
    expect(await screen.findByText('새로 넣을 기록이 없습니다.')).toBeTruthy()

    vi.mocked(restoreAccount).mockResolvedValueOnce(result({ addedServiceIntervals: 2 }))
    choose(JSON.stringify({ vehicles: [] }))
    expect(await screen.findByText('새 기록은 없고 차량별 정비 주기 2개를 되살렸습니다.')).toBeTruthy()
  })

  it('같은 번호판의 차에 더했으면 그 수와 되살린 주기를 덧붙인다', async () => {
    vi.mocked(restoreAccount).mockResolvedValue(
      result({ addedRenewals: 1, mergedVehicles: 1, addedServiceIntervals: 3 }),
    )
    renderWithProviders(<RestoreForm />)
    choose(JSON.stringify({ vehicles: [] }))

    const notice = await screen.findByText(/차량 0대와 기록 1건\(일정 1건\)을 넣었습니다/)
    expect(notice.textContent).toContain('이미 있던 차량 1대')
    expect(notice.textContent).toContain('정비 주기 3개도')
  })

  it.each([
    ['깨진 JSON', '{not json'],
    ['vehicles 가 없는 객체', '{"cars": []}'],
    ['객체가 아닌 JSON', '42'],
    ['null', 'null'],
  ])('%s 은 보내지 않고 우리 파일이 맞는지 묻는다', async (_name, content) => {
    renderWithProviders(<RestoreForm />)
    choose(content)

    expect((await screen.findByRole('alert')).textContent).toBe('오도로그에서 내려받은 JSON 파일이 맞는지 확인해 주세요.')
    expect(restoreAccount).not.toHaveBeenCalled()
  })

  it('10MB 를 넘는 파일은 읽지도 보내지도 않는다 — 서버가 연결을 끊어 연결 실패로 보이지 않게', async () => {
    renderWithProviders(<RestoreForm />)
    choose('{"vehicles": []}', 10 * 1024 * 1024 + 1)

    expect((await screen.findByRole('alert')).textContent).toBe('보낸 내용이 너무 큽니다. 파일 크기를 확인해 주세요.')
    expect(restoreAccount).not.toHaveBeenCalled()
  })

  it('서버가 거절하면 그 코드의 문구, 칸을 모르면 기본 문구', async () => {
    vi.mocked(restoreAccount).mockRejectedValue(new ApiError(400, '잘못', { code: 'VALIDATION_FAILED' }))
    renderWithProviders(<RestoreForm />)
    choose(JSON.stringify({ vehicles: [] }))

    expect((await screen.findByRole('alert')).textContent).toBe('가져오기에 실패했습니다.')
  })

  it('가져온 기록의 칸 이름은 경로의 마지막 조각으로 알린다', async () => {
    vi.mocked(restoreAccount).mockRejectedValue(
      new ApiError(400, '잘못', { code: 'VALIDATION_FAILED', field: 'vehicles[0].plateNumber' }),
    )
    renderWithProviders(<RestoreForm />)
    choose(JSON.stringify({ vehicles: [] }))

    expect((await screen.findByRole('alert')).textContent).toContain('값을 확인해 주세요.')
  })
})

describe('RestoreForm 파일 고르기 취소', () => {
  afterEach(cleanup)

  it('고르는 창을 닫아 파일이 없으면 아무것도 하지 않는다', () => {
    vi.mocked(restoreAccount).mockReset()
    renderWithProviders(<RestoreForm />)
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [] } })

    expect(restoreAccount).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
