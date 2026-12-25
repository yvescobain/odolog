import { cleanup, fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FuelForm } from '@/features/fuel/components/FuelForm'
import type { FuelRecordResponse } from '@/features/fuel/api/types'
import { answerDialog, pickOnWheel, renderWithProviders } from '@/shared/lib/renderWithProviders'
import { createFormatter } from '@/shared/lib/format'

vi.mock('@/features/fuel/api/endpoints', () => ({
  registerFuelRecord: vi.fn(),
  updateFuelRecord: vi.fn(),
}))

const { registerFuelRecord, updateFuelRecord } = await import('@/features/fuel/api/endpoints')

const RECORD: FuelRecordResponse = {
  id: 'fuelAAAAAAAA',
  fueledAt: '2026-09-01',
  odometer: 15000,
  energy: 'FUEL',
  fuelType: null,
  liters: 32.45,
  kwh: null,
  totalCost: 55000,
  currency: 'KRW',
  memo: '처음 메모',
  resetPoint: false,
  fullTank: true,
  litersUse: 'CLOSING',
  efficiencyGap: null,
  pricePerLiter: 1695,
  distance: 500,
  efficiency: 15.4,
  efficiencySuspicious: false,
  missingRecordSuspected: false,
  dateBeforePrevious: false,
}

/** 실제로 실린 필드만. undefined 는 JSON 에서 빠짐 */
function sentFields() {
  const request = vi.mocked(updateFuelRecord).mock.calls[0][2]
  return Object.fromEntries(Object.entries(request).filter(([, value]) => value !== undefined))
}

function renderEdit() {
  const onSaved = vi.fn()
  renderWithProviders(
    <FuelForm
      vehicleId="vehicle00001"
      powertrain="COMBUSTION"
      record={RECORD}
      defaultOdometer={20000}
      onSaved={onSaved}
      onCancel={() => {}}
    />,
  )
  return onSaved
}

describe('FuelForm 수정', () => {
  // vitest globals 가 꺼져 있어 자동 정리가 없음
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(updateFuelRecord).mockReset().mockResolvedValue(RECORD)
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  it('메모만 고치면 메모만 보낸다. 주유량·금액이 지워지지 않는다', async () => {
    const onSaved = renderEdit()

    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '고친 메모' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sentFields()).toEqual({ memo: '고친 메모' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('주유량을 비우면 clearLiters 만 실린다', async () => {
    const onSaved = renderEdit()

    fireEvent.change(screen.getByLabelText(/주유량/), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    // 비운 칸은 저장 전에 한 번 확인
    await answerDialog('확인')

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sentFields()).toEqual({ clearLiters: true })
  })

  it('금액이 비어 있던 기록은 지금 통화로 받는다 — 옛 통화(USD)의 소수 자리로 바꾸지 않음', async () => {
    const onSaved = vi.fn()
    renderWithProviders(
      <FuelForm
        vehicleId="vehicle00001"
        powertrain="COMBUSTION"
        record={{ ...RECORD, totalCost: null, pricePerLiter: null, currency: 'USD' }}
        defaultOdometer={20000}
        onSaved={onSaved}
        onCancel={() => {}}
      />,
    )

    // 사용자 통화는 원화. 라벨도 원화
    fireEvent.change(screen.getByLabelText(/KRW/), { target: { value: '50000' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    // 달러로 바꾸면 5,000,000(센트)이 됨
    expect(sentFields()).toEqual({ totalCost: 50000 })
  })
})

/** 폼이 열린 채 차량 주행거리가 바뀌는 상황. 다른 카드에서 주유·갱신을 저장한 경우 */
function OdometerChangesWhileOpen({ onSaved }: { onSaved: () => void }) {
  const [vehicleOdometer, setVehicleOdometer] = useState(20000)
  return (
    <>
      <button type="button" onClick={() => setVehicleOdometer(20500)}>
        차량 주행거리 갱신
      </button>
      <FuelForm
        vehicleId="vehicle00001"
        powertrain="COMBUSTION"
        record={null}
        defaultOdometer={vehicleOdometer}
        onSaved={onSaved}
        onCancel={() => {}}
      />
    </>
  )
}

describe('FuelForm 등록', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(registerFuelRecord).mockReset().mockResolvedValue(RECORD)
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
    expect(screen.getByLabelText(/주행거리/)).toHaveProperty('value', '20500')
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    // 비운 주유량·금액 확인
    await answerDialog('확인')

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(vi.mocked(registerFuelRecord).mock.calls[0][1].odometer).toBe(20500)
  })
})

describe('FuelForm 충전', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(registerFuelRecord).mockReset().mockResolvedValue(RECORD)
    vi.mocked(updateFuelRecord).mockReset().mockResolvedValue(RECORD)
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  it('전기차의 새 기록은 고르지 않아도 충전이고 kWh 로 보낸다', async () => {
    const onSaved = vi.fn()
    renderWithProviders(
      <FuelForm
        vehicleId="vehicle00001"
        powertrain="ELECTRIC"
        record={null}
        defaultOdometer={20000}
        onSaved={onSaved}
        onCancel={() => {}}
      />,
    )

    expect(screen.queryByLabelText('기록')).toBeNull()
    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '20300' } })
    fireEvent.change(screen.getByLabelText('충전량 (kWh)'), { target: { value: '42.8' } })
    fireEvent.change(screen.getByLabelText(/KRW/), { target: { value: '15000' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    const request = vi.mocked(registerFuelRecord).mock.calls[0][1]
    expect(request.energy).toBe('ELECTRIC')
    expect(request.kwh).toBe(42.8)
    expect(request.liters).toBeNull()
  })

  it('플러그인은 주유·충전을 고르고, 고른 쪽의 칸으로 바뀐다', async () => {
    renderWithProviders(
      <FuelForm
        vehicleId="vehicle00001"
        powertrain="PLUG_IN_HYBRID"
        record={null}
        defaultOdometer={20000}
        onSaved={() => {}}
        onCancel={() => {}}
      />,
    )

    expect(screen.getByLabelText('주유량 (L)')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('기록'), { target: { value: 'ELECTRIC' } })
    expect(screen.getByLabelText('충전량 (kWh)')).toBeTruthy()
  })

  it('충전 기록을 비우면 clearKwh 만 보낸다', async () => {
    const onSaved = vi.fn()
    renderWithProviders(
      <FuelForm
        vehicleId="vehicle00001"
        powertrain="ELECTRIC"
        record={{ ...RECORD, energy: 'ELECTRIC', liters: null, kwh: 40 }}
        defaultOdometer={20000}
        onSaved={onSaved}
        onCancel={() => {}}
      />,
    )

    fireEvent.change(screen.getByLabelText('충전량 (kWh)'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await answerDialog('확인')

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sentFields()).toEqual({ clearKwh: true })
  })
})

/** 등록·수정 공용 그리기. 단위·통화는 overrides 로 */
function renderForm(
  props: Partial<Parameters<typeof FuelForm>[0]> = {},
  overrides: Parameters<typeof renderWithProviders>[1] = {},
) {
  const onSaved = vi.fn()
  const onCancel = vi.fn()
  renderWithProviders(
    <FuelForm
      vehicleId="vehicle00001"
      powertrain="COMBUSTION"
      record={null}
      defaultOdometer={20000}
      onSaved={onSaved}
      onCancel={onCancel}
      {...props}
    />,
    overrides,
  )
  return { onSaved, onCancel }
}

const US = {
  unitSystem: 'MPG_US' as const,
  currency: 'USD',
  f: createFormatter({ locale: 'en-US', language: 'EN', unitSystem: 'MPG_US', currency: 'USD' }),
}

describe('FuelForm 세부', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(registerFuelRecord).mockReset().mockResolvedValue(RECORD)
    vi.mocked(updateFuelRecord).mockReset().mockResolvedValue(RECORD)
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  it('수정에서 아무것도 안 고치고 저장하면 요청 없이 닫는다', async () => {
    const { onSaved, onCancel } = renderForm({ record: RECORD })

    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await vi.waitFor(() => expect(onCancel).toHaveBeenCalled())
    expect(updateFuelRecord).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('모든 칸을 고치면 바뀐 값이 다 실린다', async () => {
    const { onSaved } = renderForm({ record: RECORD })

    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '15200' } })
    fireEvent.change(screen.getByLabelText(/주유량/), { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText(/KRW/), { target: { value: '70000' } })
    fireEvent.click(screen.getByLabelText('가득 채움'))
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sentFields()).toEqual({ odometer: 15200, liters: 40, totalCost: 70000, fullTank: false, memo: '' })
  })

  it('금액을 비우면 확인 뒤 clearTotalCost 만', async () => {
    const { onSaved } = renderForm({ record: RECORD })

    fireEvent.change(screen.getByLabelText(/KRW/), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('결제 금액이 비어 있어 유류비')
    expect(dialog.textContent).not.toContain('주유량이 비어')
    await answerDialog('확인')

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sentFields()).toEqual({ clearTotalCost: true })
  })

  it('이미 비어 있던 주유량·금액은 다시 묻지 않는다', async () => {
    const { onSaved } = renderForm({ record: { ...RECORD, liters: null, totalCost: null, pricePerLiter: null } })

    expect(screen.getByLabelText(/주유량/)).toHaveProperty('value', '')
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('확인 창에서 취소하면 보내지 않는다', async () => {
    const { onSaved } = renderForm()

    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    const dialog = await screen.findByRole('alertdialog')
    // 주행거리 그대로·주유량·금액 비움 셋을 한 번에
    expect(dialog.textContent).toContain('이대로 저장하면:')
    expect(dialog.textContent).toContain('주유량이 비어')
    expect(dialog.textContent).toContain('결제 금액이 비어')
    expect(dialog.textContent).toContain('계속할까요?')
    await answerDialog('취소')

    expect(registerFuelRecord).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('저장이 실패하면 오류를 보이고 버튼을 다시 누를 수 있다', async () => {
    vi.mocked(updateFuelRecord).mockRejectedValue(new Error('network'))
    const { onSaved } = renderForm({ record: RECORD })

    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '고침' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    expect(await screen.findByText('저장에 실패했습니다.')).toBeTruthy()
    expect(screen.getByRole('button', { name: '저장' })).toHaveProperty('disabled', false)
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('주행거리 도움말: 비움 → 과거 → 급증 → 평소 순', () => {
    renderForm()
    const field = screen.getByLabelText(/주행거리/)
    const hint = () => document.body.textContent ?? ''

    fireEvent.change(field, { target: { value: '' } })
    expect(hint()).toContain('주행거리를 적지 않으면 연비를 계산할 수 없습니다.')
    fireEvent.change(field, { target: { value: '19000' } })
    expect(hint()).toContain('보다 작습니다')
    fireEvent.change(field, { target: { value: '90000' } })
    expect(hint()).toContain('크게 뜁니다')
    fireEvent.change(field, { target: { value: '20100' } })
    expect(hint()).toContain('계기판 숫자.')
  })

  it('급증한 주행거리는 저장 전에 묻고, 등록 메모는 적었을 때만 싣는다', async () => {
    const { onSaved } = renderForm()

    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '90000' } })
    fireEvent.change(screen.getByLabelText(/주유량/), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText(/KRW/), { target: { value: '50000' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('90,000')
    await answerDialog('확인')

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    const request = vi.mocked(registerFuelRecord).mock.calls[0][1]
    expect(request).toMatchObject({ odometer: 90000, liters: 30, totalCost: 50000, energy: 'FUEL', kwh: null, fullTank: true })
    expect(request.memo).toBeUndefined()
  })

  it('양과 금액을 적으면 단가를 채우고, 양이 0 이면 비워 둔다', () => {
    renderForm()
    const price = screen.getByLabelText('L당 단가')

    fireEvent.change(screen.getByLabelText(/KRW/), { target: { value: '50000' } })
    expect(price).toHaveProperty('value', '')
    fireEvent.change(screen.getByLabelText(/주유량/), { target: { value: '0' } })
    expect(price).toHaveProperty('value', '')
    fireEvent.change(screen.getByLabelText(/주유량/), { target: { value: '25' } })
    expect(price).toHaveProperty('value', '2000')
  })

  it('금액과 단가만 적으면 주유량을 계산해 보낸다. 못 보냈다 다시 눌러도 같은 번호, 고치면 새 번호', async () => {
    vi.mocked(registerFuelRecord).mockReset().mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(RECORD)
    const { onSaved } = renderForm()
    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '20500' } })
    fireEvent.change(screen.getByLabelText(/KRW/), { target: { value: '50000' } })
    fireEvent.change(screen.getByLabelText('L당 단가'), { target: { value: '1650' } })
    expect(screen.getByLabelText(/주유량/)).toHaveProperty('value', '30.3')

    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await vi.waitFor(() => expect(registerFuelRecord).toHaveBeenCalledTimes(2))
    await screen.findByRole('alert')
    fireEvent.change(screen.getByLabelText(/메모/), { target: { value: '셀프' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())

    const calls = vi.mocked(registerFuelRecord).mock.calls
    expect(calls[0][1]).toMatchObject({ liters: 30.3, totalCost: 50000 })
    expect(calls[0][1]).not.toHaveProperty('price')
    expect(calls[0][2]).toMatch(/^[0-9a-f-]{36}$/)
    expect(calls[1][2]).toBe(calls[0][2])
    expect(calls[2][2]).not.toBe(calls[0][2])
  })

  it('가득 채움을 끄면 도움말이 덜 채운 쪽으로, 충전은 완충 문구로', () => {
    renderForm()
    expect(document.body.textContent).toContain('가득 채운 주유 사이로')
    fireEvent.click(screen.getByLabelText('가득 채움'))
    expect(document.body.textContent).toContain('다음 가득 주유의 연비에 합쳐')
    cleanup()

    renderForm({ powertrain: 'ELECTRIC' })
    expect(document.body.textContent).toContain('완충한 충전 사이로')
    fireEvent.click(screen.getByLabelText('완충'))
    expect(document.body.textContent).toContain('다음 완충의 전비에 합쳐')
    expect(document.body.textContent).toContain('충전비 합계에서 빠집니다')
  })

  it('충전 등록의 확인 창은 충전 문구', async () => {
    renderForm({ powertrain: 'ELECTRIC' })

    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('충전량이 비어')
    expect(dialog.textContent).toContain('충전비 합계')
    await answerDialog('취소')
  })

  it('충전 기록 수정은 kWh 만 바꿔 보내고, 비어 있던 kWh 는 빈 칸', async () => {
    const charge = { ...RECORD, energy: 'ELECTRIC' as const, liters: null, kwh: null }
    const { onSaved } = renderForm({ powertrain: 'PLUG_IN_HYBRID', record: charge })

    // 고친 기록은 에너지를 못 바꿈
    expect(screen.queryByLabelText('기록')).toBeNull()
    expect(screen.getByLabelText('충전량 (kWh)')).toHaveProperty('value', '')
    fireEvent.change(screen.getByLabelText('충전량 (kWh)'), { target: { value: '41.23' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sentFields()).toEqual({ kwh: 41.23 })
  })

  it('미국 단위는 마일·갤런(소수 셋째 자리)로 보이고 바꾼 칸만 km·L 로 되돌려 보낸다', async () => {
    const { onSaved } = renderForm({ record: { ...RECORD, currency: 'USD', totalCost: 4500 } }, US)

    expect(screen.getByLabelText(/\(gal\)/)).toHaveProperty('placeholder', '9.87')
    expect(screen.getByLabelText(/\(gal\)/)).toHaveProperty('step', '0.001')
    expect(screen.getByLabelText(/\(gal\)/)).toHaveProperty('min', '0.002')
    // 32.45L = 8.572gal
    expect(screen.getByLabelText(/\(gal\)/)).toHaveProperty('value', '8.572')
    expect(screen.getByLabelText(/USD/)).toHaveProperty('value', '45')

    fireEvent.change(screen.getByLabelText(/\(gal\)/), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: /Save|저장/ }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    // 손대지 않은 주행거리·금액은 그대로, 갤런만 리터로
    expect(sentFields()).toEqual({ liters: 37.85 })
  })

  it('공유받은 차의 새 기록은 차 주인의 통화로 받는다', () => {
    renderForm({ currency: 'JPY' })

    expect(screen.getByLabelText(/JPY/)).toHaveProperty('step', '1')
  })

  it('수정 폼은 차량 주행거리가 바뀌어도 기록의 주행거리를 그대로 둔다', () => {
    function Wrapper() {
      const [odometer, setOdometer] = useState(20000)
      return (
        <>
          <button type="button" onClick={() => setOdometer(20500)}>
            갱신
          </button>
          <FuelForm
            vehicleId="vehicle00001"
            powertrain="COMBUSTION"
            record={RECORD}
            defaultOdometer={odometer}
            onSaved={() => {}}
            onCancel={() => {}}
          />
        </>
      )
    }
    renderWithProviders(<Wrapper />)

    fireEvent.click(screen.getByRole('button', { name: '갱신' }))
    expect(screen.getByLabelText(/주행거리/)).toHaveProperty('value', '15000')
  })

  it('등록 폼에서 직접 적은 주행거리는 차량 값이 바뀌어도 남는다', () => {
    function Wrapper() {
      const [odometer, setOdometer] = useState(20000)
      return (
        <>
          <button type="button" onClick={() => setOdometer(20500)}>
            갱신
          </button>
          <FuelForm
            vehicleId="vehicle00001"
            powertrain="COMBUSTION"
            record={null}
            defaultOdometer={odometer}
            onSaved={() => {}}
            onCancel={() => {}}
          />
        </>
      )
    }
    renderWithProviders(<Wrapper />)

    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '20300' } })
    fireEvent.click(screen.getByRole('button', { name: '갱신' }))
    expect(screen.getByLabelText(/주행거리/)).toHaveProperty('value', '20300')
    // 기준만 새 값 — 20300 은 이제 과거
    expect(document.body.textContent).toContain('보다 작습니다')
  })
})

describe('FuelForm 유종', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(registerFuelRecord).mockReset().mockResolvedValue(RECORD)
    vi.mocked(updateFuelRecord).mockReset().mockResolvedValue(RECORD)
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  function renderForm(powertrain: 'COMBUSTION' | 'PLUG_IN_HYBRID', record: FuelRecordResponse | null) {
    const onSaved = vi.fn()
    renderWithProviders(
      <FuelForm
        vehicleId="vehicle00001"
        powertrain={powertrain}
        defaultFuelType="GASOLINE"
        record={record}
        defaultOdometer={20000}
        onSaved={onSaved}
        onCancel={() => {}}
      />,
    )
    return onSaved
  }

  function fillNew(amountLabel: RegExp) {
    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '20500' } })
    fireEvent.change(screen.getByLabelText(amountLabel), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText(/결제 금액/), { target: { value: '50000' } })
  }

  it('새 기록은 차량의 유종에서 시작하고, 고친 값을 보낸다', async () => {
    const onSaved = renderForm('COMBUSTION', null)
    expect(screen.getByRole('button', { name: '유종' }).textContent).toContain('휘발유')
    fillNew(/주유량/)
    pickOnWheel('유종', '고급 휘발유')
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(vi.mocked(registerFuelRecord).mock.calls[0][1].fuelType).toBe('PREMIUM_GASOLINE')
  })

  it('플러그인에서 충전을 고르면 유종 칸이 없고 null 로 보낸다', async () => {
    const onSaved = renderForm('PLUG_IN_HYBRID', null)
    fireEvent.change(screen.getByLabelText('기록'), { target: { value: 'ELECTRIC' } })
    expect(screen.queryByLabelText('유종')).toBeNull()
    fillNew(/충전량/)
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(vi.mocked(registerFuelRecord).mock.calls[0][1].fuelType).toBeNull()
  })

  it('수정은 기록의 유종을 보이고(차량 것이 아니라), 비우면 clear 플래그', async () => {
    const onSaved = renderForm('COMBUSTION', { ...RECORD, fuelType: 'DIESEL' })
    expect(screen.getByRole('button', { name: '유종' }).textContent).toContain('경유')
    pickOnWheel('유종', '모름')
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sentFields()).toEqual({ clearFuelType: true })
  })
})
