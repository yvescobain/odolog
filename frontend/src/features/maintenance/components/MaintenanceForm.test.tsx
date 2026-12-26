import { cleanup, fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MaintenanceForm } from '@/features/maintenance/components/MaintenanceForm'
import type { MaintenanceRecordResponse } from '@/features/maintenance/api/types'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/maintenance/api/endpoints', () => ({
  registerRecord: vi.fn(),
  updateRecord: vi.fn(),
  fetchVehicleServiceTypes: vi.fn(async () => [{ id: 'typeAAAAAAAA', name: '블랙박스 점검', intervalKm: null, intervalMonths: 12 }]),
}))

const { registerRecord, updateRecord, fetchVehicleServiceTypes } = await import('@/features/maintenance/api/endpoints')

const SAVED: MaintenanceRecordResponse = {
  id: 'mntAAAAAAAAA',
  type: 'ENGINE_OIL',
  customTypeId: null,
  customTypeName: null,
  description: null,
  cost: null,
  currency: 'KRW',
  serviceOdometer: 45000,
  serviceDate: '2026-09-01',
}

/** 폼이 열린 채 차량 주행거리가 바뀌는 상황. 다른 카드에서 주유·갱신을 저장한 경우 */
function OdometerChangesWhileOpen({ onSaved }: { onSaved: () => void }) {
  const [vehicleOdometer, setVehicleOdometer] = useState(45000)
  return (
    <>
      <button type="button" onClick={() => setVehicleOdometer(45500)}>
        차량 주행거리 갱신
      </button>
      <MaintenanceForm
        vehicleId="vehicle00001"
        record={null}
        defaultOdometer={vehicleOdometer}
        onSaved={onSaved}
        onCancel={() => {}}
      />
    </>
  )
}

describe('MaintenanceForm 다른 화면에서 고르고 온 종류', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  const open = (preset: { type: string; customTypeName: string | null }, record: MaintenanceRecordResponse | null = null) =>
    renderWithProviders(
      <MaintenanceForm vehicleId="vehicle00001" record={record} preset={preset} defaultOdometer={45000} onSaved={() => {}} onCancel={() => {}} />,
    )
  const chosen = () => screen.getByLabelText<HTMLSelectElement>('정비 종류').value

  it('그 종류로 시작하고, 모르는 종류·종류 없음은 비워 둔다', () => {
    open({ type: 'TIRE', customTypeName: null })
    expect(chosen()).toBe('TIRE')
    cleanup()
    open({ type: 'NEW_ONE', customTypeName: null })
    expect(chosen()).toBe('')
    cleanup()
    open({ type: '', customTypeName: null })
    expect(chosen()).toBe('')
  })

  it('만든 종류는 목록을 받은 뒤 이름으로 고른다. 그새 직접 골랐거나 없는 이름이면 그대로', async () => {
    open({ type: 'OTHER', customTypeName: '블랙박스 점검' })
    await screen.findByRole('option', { name: '블랙박스 점검' })
    expect(chosen()).toBe('custom:typeAAAAAAAA')
    cleanup()

    open({ type: 'OTHER', customTypeName: '블랙박스 점검' })
    fireEvent.change(screen.getByLabelText('정비 종류'), { target: { value: 'TIRE' } })
    await screen.findByRole('option', { name: '블랙박스 점검' })
    expect(chosen()).toBe('TIRE')
    cleanup()

    open({ type: 'OTHER', customTypeName: '지운 종류' })
    await screen.findByRole('option', { name: '블랙박스 점검' })
    expect(chosen()).toBe('')
  })

  it('고치는 기록의 종류는 바꾸지 않는다', () => {
    open({ type: 'TIRE', customTypeName: null }, SAVED)
    expect(chosen()).toBe('ENGINE_OIL')
  })
})

describe('MaintenanceForm 등록', () => {
  // vitest globals 가 꺼져 있어 자동 정리가 없음
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(registerRecord).mockReset().mockResolvedValue(SAVED)
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  it('폼을 연 뒤 차량 주행거리가 바뀌면 손대지 않은 칸은 새 값으로 따라가고 보이는 값 그대로 보낸다', async () => {
    const onSaved = vi.fn()
    renderWithProviders(<OdometerChangesWhileOpen onSaved={onSaved} />)

    fireEvent.click(screen.getByRole('button', { name: '차량 주행거리 갱신' }))
    expect(screen.getByLabelText(/주행거리/)).toHaveProperty('value', '45500')
    fireEvent.change(screen.getByLabelText('정비 종류'), { target: { value: 'ENGINE_OIL' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(vi.mocked(registerRecord).mock.calls[0][1].serviceOdometer).toBe(45500)
  })

  it('새 기록은 종류가 비어 있고, 고르지 않으면 등록하지 않는다 — 그냥 누른 등록이 주기를 오늘로 되돌리지 않게', async () => {
    const onSaved = vi.fn()
    renderWithProviders(<OdometerChangesWhileOpen onSaved={onSaved} />)

    expect(screen.getByLabelText('정비 종류')).toHaveProperty('value', '')
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(registerRecord).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('직접 적은 주행거리는 그대로 두고, 바뀐 차량 값보다 작으면 과거 안내를 띄운다', () => {
    renderWithProviders(<OdometerChangesWhileOpen onSaved={() => {}} />)

    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '45200' } })
    expect(screen.queryByText(/보다 작습니다/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '차량 주행거리 갱신' }))

    expect(screen.getByLabelText(/주행거리/)).toHaveProperty('value', '45200')
    expect(screen.getByText(/보다 작습니다/)).toBeTruthy()
  })

  it('주행거리가 크게 뛰면 저장 전에 칸 아래에서 자릿수를 확인하라고 알린다 — 주유 폼과 같게', () => {
    renderWithProviders(<OdometerChangesWhileOpen onSaved={() => {}} />)

    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '450000' } })

    expect(screen.getByText(/크게 뜁니다/)).toBeTruthy()
  })
})

describe('MaintenanceForm 수정', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(updateRecord).mockReset().mockResolvedValue(SAVED)
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  it('비용이 비어 있던 기록은 지금 통화로 받는다 — 옛 통화(USD)의 소수 자리로 바꾸지 않음', async () => {
    const onSaved = vi.fn()
    const { container } = renderWithProviders(
      <MaintenanceForm
        vehicleId="vehicle00001"
        record={{ ...SAVED, currency: 'USD' }}
        defaultOdometer={45000}
        onSaved={onSaved}
        onCancel={() => {}}
      />,
    )

    // 사용자 통화는 원화. 라벨도 원화
    expect(screen.getByLabelText(/KRW/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/KRW/), { target: { value: '50000' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    // 달러로 바꾸면 5,000,000(센트)이 됨
    expect(vi.mocked(updateRecord).mock.calls[0][2].cost).toBe(50000)
  })

  it('만든 종류로 바꾸면 기타 + 그 종류를, 기본 종류로 되돌리면 종류만 보내 만든 종류를 뗀다', async () => {
    const onSaved = vi.fn()
    const { container } = renderWithProviders(
      <MaintenanceForm vehicleId="vehicle00001" record={SAVED} defaultOdometer={45000} onSaved={onSaved} onCancel={() => {}} />,
    )

    // 목록을 받은 뒤 내 종류 묶음이 생김
    await screen.findByRole('option', { name: '블랙박스 점검' })
    fireEvent.change(screen.getByLabelText('정비 종류'), { target: { value: 'custom:typeAAAAAAAA' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith('custom:typeAAAAAAAA'))
    expect(vi.mocked(updateRecord).mock.calls[0][2]).toEqual({ type: 'OTHER', customTypeId: 'typeAAAAAAAA' })
    cleanup()

    const custom = { ...SAVED, type: 'OTHER' as const, customTypeId: 'typeAAAAAAAA', customTypeName: '블랙박스 점검' }
    const second = renderWithProviders(
      <MaintenanceForm vehicleId="vehicle00001" record={custom} defaultOdometer={45000} onSaved={onSaved} onCancel={() => {}} />,
    )
    expect(screen.getByLabelText('정비 종류')).toHaveProperty('value', 'custom:typeAAAAAAAA')
    fireEvent.change(screen.getByLabelText('정비 종류'), { target: { value: 'WIPER' } })
    fireEvent.submit(second.container.querySelector('form') as HTMLFormElement)

    await vi.waitFor(() => expect(updateRecord).toHaveBeenCalledTimes(2))
    expect(vi.mocked(updateRecord).mock.calls[1][2]).toEqual({ type: 'WIPER' })
  })
})

describe('MaintenanceForm 날짜·확인·실패', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(registerRecord).mockReset().mockResolvedValue(SAVED)
    vi.mocked(updateRecord).mockReset().mockResolvedValue(SAVED)
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  function renderNew(onSaved = vi.fn()) {
    return renderWithProviders(
      <MaintenanceForm vehicleId="vehicle00001" record={null} defaultOdometer={45000} onSaved={onSaved} onCancel={() => {}} />,
    )
  }

  const odometerInput = () => screen.getByLabelText(/정비 시 주행거리/) as HTMLInputElement

  it('지난 날짜로 바꾸면 미리 채운 오늘 주행거리를 비우고, 오늘로 돌아오면 되살린다', () => {
    renderNew()
    expect(odometerInput().value).toBe('45000')
    const date = screen.getByLabelText('정비 날짜') as HTMLInputElement
    const today = date.value

    fireEvent.change(date, { target: { value: '2026-01-15' } })
    expect(odometerInput().value).toBe('')
    expect(screen.getByText(/오늘 주행거리를 지웠습니다/)).toBeTruthy()

    fireEvent.change(date, { target: { value: today } })
    expect(odometerInput().value).toBe('45000')
  })

  it('직접 적은 주행거리는 날짜를 바꿔도 지우지 않는다', () => {
    renderNew()
    fireEvent.change(odometerInput(), { target: { value: '30000' } })
    fireEvent.change(screen.getByLabelText('정비 날짜'), { target: { value: '2026-01-15' } })
    expect(odometerInput().value).toBe('30000')
  })

  it('주행거리가 크게 뛰면 확인을 받고, 취소하면 보내지 않는다', async () => {
    const { container } = renderNew()
    fireEvent.change(screen.getByLabelText('정비 종류'), { target: { value: 'ENGINE_OIL' } })
    fireEvent.change(odometerInput(), { target: { value: '450000' } })

    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await answerDialog('취소')
    expect(registerRecord).not.toHaveBeenCalled()

    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    expect((await screen.findByRole('alertdialog')).textContent).toContain('크게 뜁니다')
    await answerDialog('확인')
    await vi.waitFor(() => expect(registerRecord).toHaveBeenCalled())
    expect(vi.mocked(registerRecord).mock.calls[0][1].serviceOdometer).toBe(450000)
  })

  it('수정에서 비용·주행거리를 비우면 비움 플래그, 날짜는 바뀐 것만', async () => {
    const onSaved = vi.fn()
    const { container } = renderWithProviders(
      <MaintenanceForm vehicleId="vehicle00001" record={{ ...SAVED, cost: 30000 }} defaultOdometer={45000} onSaved={onSaved} onCancel={() => {}} />,
    )
    fireEvent.change(screen.getByLabelText(/비용/), { target: { value: '' } })
    fireEvent.change(odometerInput(), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('정비 날짜'), { target: { value: '2026-08-20' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(vi.mocked(updateRecord).mock.calls[0][2]).toEqual({
      clearCost: true,
      clearServiceOdometer: true,
      serviceDate: '2026-08-20',
    })
  })

  it('수정에서 아무것도 안 바꾸고 저장하면 요청 없이 닫는다', async () => {
    const onCancel = vi.fn()
    const { container } = renderWithProviders(
      <MaintenanceForm vehicleId="vehicle00001" record={SAVED} defaultOdometer={45000} onSaved={() => {}} onCancel={onCancel} />,
    )
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await vi.waitFor(() => expect(onCancel).toHaveBeenCalled())
    expect(updateRecord).not.toHaveBeenCalled()
  })

  it('저장이 실패하면 폼 안에 알린다', async () => {
    vi.mocked(registerRecord).mockRejectedValue(new TypeError('Failed to fetch'))
    const onSaved = vi.fn()
    const { container } = renderNew(onSaved)
    fireEvent.change(screen.getByLabelText('정비 종류'), { target: { value: 'ENGINE_OIL' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    expect((await screen.findByRole('alert')).textContent).toBe('저장에 실패했습니다.')
    expect(onSaved).not.toHaveBeenCalled()
  })
})

describe('MaintenanceForm 세부', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(registerRecord).mockReset().mockResolvedValue(SAVED)
    vi.mocked(updateRecord).mockReset().mockResolvedValue(SAVED)
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('고치는 기록의 만든 종류가 목록에 없어도 그 이름으로 고른 채 연다', async () => {
    vi.mocked(fetchVehicleServiceTypes).mockResolvedValueOnce([])
    const record = { ...SAVED, type: 'OTHER' as const, customTypeId: 'goneAAAAAAAA', customTypeName: '지운 종류' }
    renderWithProviders(
      <MaintenanceForm vehicleId="vehicle00001" record={record} defaultOdometer={45000} onSaved={() => {}} onCancel={() => {}} />,
    )

    expect(await screen.findByRole('option', { name: '지운 종류' })).toBeTruthy()
    expect(screen.getByLabelText('정비 종류')).toHaveProperty('value', 'custom:goneAAAAAAAA')
  })

  it('주행거리를 몰랐던 기록은 빈 칸으로 열고, 적으면 그 값을 보낸다. 손대지 않은 비용은 보내지 않는다', async () => {
    const onSaved = vi.fn()
    const { container } = renderWithProviders(
      <MaintenanceForm
        vehicleId="vehicle00001"
        record={{ ...SAVED, serviceOdometer: null, cost: 30000 }}
        defaultOdometer={45000}
        onSaved={onSaved}
        onCancel={() => {}}
      />,
    )

    const odometer = screen.getByLabelText(/정비 시 주행거리/) as HTMLInputElement
    expect(odometer.value).toBe('')
    expect(screen.getByLabelText<HTMLInputElement>(/비용/).value).toBe('30000')
    fireEvent.change(odometer, { target: { value: '44000' } })
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '앞 범퍼' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith('ENGINE_OIL'))
    expect(vi.mocked(updateRecord).mock.calls[0][2]).toEqual({ serviceOdometer: 44000, description: '앞 범퍼' })
  })

  it('수정 폼은 차량 주행거리가 바뀌어도 그때 주행거리를 그대로 둔다', () => {
    function Wrapper() {
      const [odometer, setOdometer] = useState(45000)
      return (
        <>
          <button type="button" onClick={() => setOdometer(46000)}>
            갱신
          </button>
          <MaintenanceForm vehicleId="vehicle00001" record={SAVED} defaultOdometer={odometer} onSaved={() => {}} onCancel={() => {}} />
        </>
      )
    }
    renderWithProviders(<Wrapper />)

    fireEvent.click(screen.getByRole('button', { name: '갱신' }))
    expect(screen.getByLabelText<HTMLInputElement>(/정비 시 주행거리/).value).toBe('45000')
  })

  it('등록은 고른 종류·비용·메모를 실어 보내고, 공유받은 차는 주인 통화로 받는다', async () => {
    const onSaved = vi.fn()
    const { container } = renderWithProviders(
      <MaintenanceForm vehicleId="vehicle00001" currency="USD" record={null} defaultOdometer={45000} onSaved={onSaved} onCancel={() => {}} />,
    )

    fireEvent.change(screen.getByLabelText('정비 종류'), { target: { value: 'TIRE' } })
    fireEvent.change(screen.getByLabelText(/USD/), { target: { value: '12.5' } })
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '앞바퀴' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith('TIRE'))
    expect(vi.mocked(registerRecord).mock.calls[0][1]).toMatchObject({
      type: 'TIRE',
      cost: 1250,
      description: '앞바퀴',
      serviceOdometer: 45000,
    })
  })
})
