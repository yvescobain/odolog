import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { OdometerForm } from '@/features/vehicles/components/OdometerForm'
import type { VehicleResponse } from '@/features/vehicles/api/types'
import { ApiError } from '@/shared/api/client'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/vehicles/api/endpoints', () => ({
  updateOdometer: vi.fn(),
}))

const { updateOdometer } = await import('@/features/vehicles/api/endpoints')

const vehicle: VehicleResponse = {
  id: 'vehicle00001',
  plateNumber: '12가3456',
  manufacturer: '기아',
  modelName: '카니발',
  modelYear: 2020,
  color: null,
  customColor: null,
  powertrain: 'COMBUSTION',
  fuelType: null,
  bodyType: null, photoId: null,
  odometer: 45000,
  overdueServiceCount: null,
  dueSoonServiceCount: null,
  role: 'OWNER',
  ownerNickname: null,
  currency: 'KRW',
}

describe('OdometerForm — 앞서 뜬 409 안내', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(updateOdometer).mockReset().mockResolvedValue(vehicle)
  })

  function submit(value: string, onConflict: (message: string | null) => void) {
    renderWithProviders(
      <OdometerForm
        vehicle={vehicle}
        onUpdated={() => {}}
        conflict={{ message: '다른 곳에서 먼저 바뀌었습니다.', staleOdometer: 45000 }}
        onConflict={onConflict}
      />,
    )
    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value } })
    fireEvent.submit(screen.getByLabelText(/주행거리/).closest('form')!)
  }

  it('확인 창에서 취소하면 아무것도 안 보냈으니 남는다', async () => {
    const onConflict = vi.fn()

    // 감소 → 확인 창
    submit('40000', onConflict)
    await answerDialog('취소')

    expect(updateOdometer).not.toHaveBeenCalled()
    expect(onConflict).not.toHaveBeenCalled()
  })

  it('확인하고 보내면 지운다', async () => {
    const onConflict = vi.fn()

    submit('40000', onConflict)
    await answerDialog('확인')

    await waitFor(() => expect(onConflict).toHaveBeenCalledWith(null))
    expect(updateOdometer).toHaveBeenCalledWith('vehicle00001', { odometer: 40000, force: true })
  })
})

describe('OdometerForm — 올리기·급증·공유받은 사람·실패', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(updateOdometer).mockReset().mockResolvedValue({ ...vehicle, odometer: 46000 })
  })

  function renderForm(
    target: VehicleResponse = vehicle,
    handlers: { onUpdated?: (v: VehicleResponse) => void; onConflict?: (m: string | null) => void } = {},
    options: Parameters<typeof renderWithProviders>[1] = {},
  ) {
    renderWithProviders(
      <OdometerForm
        vehicle={target}
        onUpdated={handlers.onUpdated ?? (() => {})}
        conflict={null}
        onConflict={handlers.onConflict ?? (() => {})}
      />,
      options,
    )
  }

  function submit(value: string) {
    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value } })
    fireEvent.submit(screen.getByLabelText(/주행거리/).closest('form')!)
  }

  it('올리기는 묻지 않고 force 없이 보내고, 받은 차량을 돌려준다', async () => {
    const onUpdated = vi.fn()
    renderForm(vehicle, { onUpdated })
    submit('46000')

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith({ ...vehicle, odometer: 46000 }))
    expect(updateOdometer).toHaveBeenCalledWith('vehicle00001', { odometer: 46000, force: false })
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('크게 뛰면 확인을 받는다 — 취소하면 보내지 않는다', async () => {
    renderForm()
    submit('450000')
    expect((await screen.findByRole('alertdialog')).textContent).toContain('450,000')
    await answerDialog('취소')
    expect(updateOdometer).not.toHaveBeenCalled()
  })

  it('공유받은 사람이 줄이면 주인만 할 수 있다고 알리고 보내지 않는다', async () => {
    renderForm({ ...vehicle, role: 'MEMBER', ownerNickname: '엄마' })
    submit('40000')

    expect((await screen.findByRole('alertdialog')).textContent).toContain('차 주인만')
    await answerDialog('확인')
    expect(updateOdometer).not.toHaveBeenCalled()
  })

  it('마일 사용자가 안 고치고 저장하면 저장값 km 그대로 — 왕복 오차로 줄지 않게', async () => {
    renderForm(vehicle, {}, { unitSystem: 'MPG_US' })
    fireEvent.submit(screen.getByLabelText(/주행거리/).closest('form')!)
    await waitFor(() => expect(updateOdometer).toHaveBeenCalledWith('vehicle00001', { odometer: 45000, force: false }))
  })

  it('409 는 부모에게 넘기고, 다른 실패는 폼 안에 적는다', async () => {
    const onConflict = vi.fn()
    vi.mocked(updateOdometer).mockRejectedValueOnce(new ApiError(409, '동시 수정', { code: 'CONCURRENT_UPDATE' }))
    renderForm(vehicle, { onConflict })
    submit('46000')
    await waitFor(() => expect(onConflict).toHaveBeenLastCalledWith(expect.stringMatching(/.+/)))
    expect(screen.queryByRole('alert')).toBeNull()

    vi.mocked(updateOdometer).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    submit('46100')
    expect((await screen.findByRole('alert')).textContent).not.toBe('')
  })
})

describe('OdometerForm 세부', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(updateOdometer).mockReset().mockResolvedValue({ ...vehicle, odometer: 450000 })
  })

  it('크게 뛰어도 확인하면 그 값을 보낸다', async () => {
    const onUpdated = vi.fn()
    renderWithProviders(<OdometerForm vehicle={vehicle} onUpdated={onUpdated} conflict={null} onConflict={() => {}} />)

    fireEvent.change(screen.getByLabelText(/주행거리/), { target: { value: '450000' } })
    fireEvent.submit(screen.getByLabelText(/주행거리/).closest('form')!)
    await answerDialog('확인')

    await waitFor(() => expect(updateOdometer).toHaveBeenCalledWith('vehicle00001', { odometer: 450000, force: false }))
    expect(onUpdated).toHaveBeenCalled()
  })

  it('409 뒤 최신 값을 받았으면 문구에 현재 값을 붙인다, 받기 전이면 그대로', () => {
    const conflict = { message: '다른 곳에서 바뀜', staleOdometer: 44000 }
    renderWithProviders(<OdometerForm vehicle={vehicle} onUpdated={() => {}} conflict={conflict} onConflict={() => {}} />)
    expect(screen.getByRole('alert').textContent).toBe('다른 곳에서 바뀜 (현재 45,000km)')
    cleanup()

    renderWithProviders(
      <OdometerForm vehicle={vehicle} onUpdated={() => {}} conflict={{ ...conflict, staleOdometer: 45000 }} onConflict={() => {}} />,
    )
    expect(screen.getByRole('alert').textContent).toBe('다른 곳에서 바뀜')
  })
})
