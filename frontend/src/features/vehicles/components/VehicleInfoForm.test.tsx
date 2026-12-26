import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { VehicleResponse } from '@/features/vehicles/api/types'
import { VehicleInfoForm } from '@/features/vehicles/components/VehicleInfoForm'
import { ApiError } from '@/shared/api/client'
import { pickOnWheel, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/vehicles/api/endpoints', () => ({ updateVehicle: vi.fn() }))
const { updateVehicle } = await import('@/features/vehicles/api/endpoints')

const vehicle: VehicleResponse = {
  id: 'VEH000000001',
  plateNumber: '12가3456',
  manufacturer: '현대',
  modelName: '아반떼',
  modelYear: 2023,
  odometer: 45000,
  color: 'RED',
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

function openForm(v: VehicleResponse = vehicle, onUpdated = vi.fn()) {
  renderWithProviders(<VehicleInfoForm vehicle={v} onUpdated={onUpdated} />)
  fireEvent.click(screen.getByRole('button', { name: '수정' }))
  return onUpdated
}

function save() {
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
}

describe('VehicleInfoForm', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(updateVehicle).mockReset()
  })

  it('닫힌 동안 일곱 값을 보여 준다 — 연식 없음은 미상, 모르는 색은 선택 안 함', () => {
    renderWithProviders(<VehicleInfoForm vehicle={{ ...vehicle, modelYear: null, color: 'PURPLE' }} onUpdated={() => {}} />)
    const list = document.querySelector('dl') as HTMLElement
    expect(within(list).getByText('12가3456')).toBeTruthy()
    expect(within(list).getByText('미상')).toBeTruthy()
    expect(within(list).getByText('모름')).toBeTruthy()
    expect(within(list).getByText('선택 안 함')).toBeTruthy()
    expect(within(list).getByText('연료')).toBeTruthy()
  })

  it('열면 번호판에 포커스', () => {
    openForm()
    expect(document.activeElement).toBe(screen.getByLabelText('번호판'))
  })

  it('아무것도 안 바꾸고 저장하면 보내지 않고 닫는다', () => {
    openForm()
    save()
    expect(updateVehicle).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '수정' })).toBeTruthy()
  })

  it('유종은 고른 값·모름으로 되돌림을 갈라 보내고, 전기로 바꾸면 칸이 사라지고 보내지 않는다', async () => {
    const diesel: VehicleResponse = { ...vehicle, fuelType: 'DIESEL' }
    vi.mocked(updateVehicle).mockResolvedValue(diesel)
    openForm()
    pickOnWheel('유종', '경유')
    save()
    await waitFor(() => expect(updateVehicle).toHaveBeenLastCalledWith(vehicle.id, { fuelType: 'DIESEL' }))
    cleanup()

    openForm(diesel)
    pickOnWheel('유종', '모름')
    save()
    await waitFor(() => expect(updateVehicle).toHaveBeenLastCalledWith(vehicle.id, { clearFuelType: true }))
    cleanup()

    openForm(diesel)
    pickOnWheel('동력', '전기')
    expect(screen.queryByLabelText('유종')).toBeNull()
    save()
    await waitFor(() => expect(updateVehicle).toHaveBeenLastCalledWith(vehicle.id, { powertrain: 'ELECTRIC' }))
  })

  it('차 종류는 고른 값·자동으로 되돌림을 갈라 보내고, 닫힌 동안 자동이면 짐작을 보여 준다', async () => {
    vi.mocked(updateVehicle).mockResolvedValue(vehicle)
    renderWithProviders(<VehicleInfoForm vehicle={vehicle} onUpdated={() => {}} />)
    expect(screen.getByText('자동 (세단)')).toBeTruthy()
    cleanup()

    openForm()
    pickOnWheel('차 종류', '해치백')
    save()
    await waitFor(() => expect(updateVehicle).toHaveBeenLastCalledWith(vehicle.id, { bodyType: 'HATCHBACK' }))
    cleanup()

    openForm({ ...vehicle, bodyType: 'HATCHBACK' })
    pickOnWheel('차 종류', '자동 (세단)')
    save()
    await waitFor(() => expect(updateVehicle).toHaveBeenLastCalledWith(vehicle.id, { clearBodyType: true }))
  })

  it('바꾼 칸만 보낸다', async () => {
    vi.mocked(updateVehicle).mockResolvedValue({ ...vehicle, modelName: '쏘나타' })
    const onUpdated = openForm()
    fireEvent.change(screen.getByLabelText('모델'), { target: { value: '쏘나타' } })
    fireEvent.change(screen.getByLabelText('연식'), { target: { value: '2024' } })
    save()

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith({ ...vehicle, modelName: '쏘나타' }))
    expect(updateVehicle).toHaveBeenCalledWith('VEH000000001', { modelName: '쏘나타', modelYear: 2024 })
  })

  it('연식 칸을 비우면 바꾸지 않는다(보내지 않음)', () => {
    openForm()
    fireEvent.change(screen.getByLabelText('연식'), { target: { value: '' } })
    save()
    expect(updateVehicle).not.toHaveBeenCalled()
  })

  it('색을 선택 안 함으로 바꾸면 null 이 아니라 비움 플래그로', async () => {
    vi.mocked(updateVehicle).mockResolvedValue({ ...vehicle, color: null })
    openForm()
    fireEvent.click(screen.getByLabelText('선택 안 함'))
    save()

    await waitFor(() => expect(updateVehicle).toHaveBeenCalledWith('VEH000000001', { clearColor: true }))
  })

  it('색상판에서 고른 색은 대문자로 customColor 에, 이름 색으로 갔다가 다시 누르면 돌아온다', async () => {
    vi.mocked(updateVehicle).mockResolvedValue(vehicle)
    openForm()
    const palette = screen.getByLabelText<HTMLInputElement>('색상판에서 고르기')
    fireEvent.change(palette, { target: { value: '#1f8a8c' } })
    expect(screen.getByText('직접 고른 색 #1F8A8C')).toBeTruthy()
    expect(screen.getAllByRole('radio').some((radio) => (radio as HTMLInputElement).checked)).toBe(false)

    fireEvent.click(screen.getByLabelText('파랑'))
    expect(screen.queryByText(/직접 고른 색/)).toBeNull()
    fireEvent.click(palette)
    save()

    await waitFor(() => expect(updateVehicle).toHaveBeenCalledWith('VEH000000001', { customColor: '#1F8A8C' }))
  })

  it('직접 고른 색의 차 — 손대지 않으면 안 보내고, 이름 색으로 바꾸면 color, 없애면 비움 플래그', async () => {
    const custom: VehicleResponse = { ...vehicle, color: null, customColor: '#1F8A8C' }
    vi.mocked(updateVehicle).mockResolvedValue(custom)
    openForm(custom)
    save()
    expect(updateVehicle).not.toHaveBeenCalled()
    expect(screen.getByText('직접 고른 색')).toBeTruthy()
    cleanup()

    openForm(custom)
    fireEvent.click(screen.getByLabelText('파랑'))
    save()
    await waitFor(() => expect(updateVehicle).toHaveBeenLastCalledWith('VEH000000001', { color: 'BLUE' }))
    cleanup()

    openForm(custom)
    fireEvent.click(screen.getByLabelText('선택 안 함'))
    save()
    await waitFor(() => expect(updateVehicle).toHaveBeenLastCalledWith('VEH000000001', { clearColor: true }))
  })

  it('색·동력을 바꾸면 그 값으로', async () => {
    vi.mocked(updateVehicle).mockResolvedValue(vehicle)
    openForm()
    fireEvent.click(screen.getByLabelText('파랑'))
    pickOnWheel('동력', '플러그인 하이브리드')
    save()

    await waitFor(() =>
      expect(updateVehicle).toHaveBeenCalledWith('VEH000000001', { color: 'BLUE', powertrain: 'PLUG_IN_HYBRID' }),
    )
  })

  it('같은 번호판이 있으면 그 문구, 폼은 열린 채', async () => {
    vi.mocked(updateVehicle).mockRejectedValue(new ApiError(409, '중복', { code: 'PLATE_DUPLICATE' }))
    const onUpdated = openForm()
    fireEvent.change(screen.getByLabelText('번호판'), { target: { value: '34나5678' } })
    save()

    expect((await screen.findByRole('alert')).textContent).toBe('이미 등록하신 차량 번호입니다.')
    expect(onUpdated).not.toHaveBeenCalled()
    expect((screen.getByLabelText('번호판') as HTMLInputElement).value).toBe('34나5678')
  })

  it('취소하면 고친 값을 버리고 수정 버튼으로 포커스', () => {
    openForm()
    fireEvent.change(screen.getByLabelText('번호판'), { target: { value: '34나5678' } })
    fireEvent.click(screen.getByRole('button', { name: '취소' }))

    expect(screen.getByText('12가3456')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '수정' }))
  })
})

describe('VehicleInfoForm 세부', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(updateVehicle).mockReset()
  })

  it('번호판·제조사를 바꾸면 그 둘만, 연식 미상 차는 빈 칸으로 열린다', async () => {
    vi.mocked(updateVehicle).mockResolvedValue(vehicle)
    openForm({ ...vehicle, modelYear: null })

    expect(screen.getByLabelText<HTMLInputElement>('연식').value).toBe('')
    fireEvent.change(screen.getByLabelText('번호판'), { target: { value: '34나5678' } })
    fireEvent.change(screen.getByLabelText('제조사'), { target: { value: '기아' } })
    save()

    await waitFor(() =>
      expect(updateVehicle).toHaveBeenCalledWith('VEH000000001', { plateNumber: '34나5678', manufacturer: '기아' }),
    )
  })

  it('모르는 색은 손대지 않으면 보내지 않는다', async () => {
    vi.mocked(updateVehicle).mockResolvedValue(vehicle)
    openForm({ ...vehicle, color: 'PURPLE' })

    fireEvent.change(screen.getByLabelText('모델'), { target: { value: '쏘나타' } })
    save()

    await waitFor(() => expect(updateVehicle).toHaveBeenCalledWith('VEH000000001', { modelName: '쏘나타' }))
  })
})
