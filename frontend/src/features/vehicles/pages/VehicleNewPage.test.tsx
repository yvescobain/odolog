import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { VehicleResponse } from '@/features/vehicles/api/types'
import { VehicleNewPage } from '@/features/vehicles/pages/VehicleNewPage'
import { ApiError } from '@/shared/api/client'
import { createFormatter } from '@/shared/lib/format'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'
import { en } from '@/shared/i18n/messages/en'

vi.mock('@/features/vehicles/api/endpoints', () => ({ registerVehicle: vi.fn() }))
const { registerVehicle } = await import('@/features/vehicles/api/endpoints')

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderPage(overrides = {}) {
  renderWithProviders(
    <MemoryRouter initialEntries={['/vehicles/new']}>
      <Routes>
        <Route path="/vehicles/new" element={<VehicleNewPage />} />
        <Route path="/vehicles/:id" element={<Where />} />
        <Route path="/vehicles" element={<Where />} />
      </Routes>
    </MemoryRouter>,
    overrides,
  )
}

function fillKorean(odometer = '45000') {
  fireEvent.change(screen.getByLabelText('차량 번호'), { target: { value: '12가3456' } })
  fireEvent.change(screen.getByLabelText('제조사'), { target: { value: '현대' } })
  fireEvent.change(screen.getByLabelText('모델명'), { target: { value: '아반떼' } })
  fireEvent.change(screen.getByLabelText('연식'), { target: { value: '2023' } })
  fireEvent.change(screen.getByLabelText('현재 주행거리 (km)'), { target: { value: odometer } })
}

describe('VehicleNewPage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(registerVehicle).mockReset()
  })

  it('숫자 칸은 숫자로, 동력은 연료·유종은 모름·색은 없음이 기본으로 보내고 새 차로 간다', async () => {
    vi.mocked(registerVehicle).mockResolvedValue({ id: 'VEH000000001' } as VehicleResponse)
    renderPage()
    fillKorean()
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/vehicles/VEH000000001'))
    expect(registerVehicle).toHaveBeenCalledWith({
      plateNumber: '12가3456',
      manufacturer: '현대',
      modelName: '아반떼',
      modelYear: 2023,
      odometer: 45000,
      color: null,
      powertrain: 'COMBUSTION',
      fuelType: null,
    })
  })

  it('고른 동력과 색을 함께 보낸다', async () => {
    vi.mocked(registerVehicle).mockResolvedValue({ id: 'VEH000000001' } as VehicleResponse)
    renderPage()
    fillKorean()
    fireEvent.change(screen.getByLabelText('동력'), { target: { value: 'ELECTRIC' } })
    fireEvent.click(screen.getByLabelText('파랑'))
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(registerVehicle).toHaveBeenCalled())
    expect(vi.mocked(registerVehicle).mock.calls[0][0]).toMatchObject({ powertrain: 'ELECTRIC', color: 'BLUE' })
  })

  it('마일 사용자의 주행거리는 km 로 바꿔 반올림해 보낸다', async () => {
    vi.mocked(registerVehicle).mockResolvedValue({ id: 'VEH000000001' } as VehicleResponse)
    renderPage({
      language: 'EN',
      locale: 'en-US',
      unitSystem: 'MPG_US',
      t: en,
      f: createFormatter({ locale: 'en-US', language: 'EN', unitSystem: 'MPG_US', currency: 'USD' }),
    })
    fireEvent.change(screen.getByLabelText(en.vehicles.form.plateNumber), { target: { value: 'ABC123' } })
    fireEvent.change(screen.getByLabelText(en.vehicles.form.manufacturer), { target: { value: 'Ford' } })
    fireEvent.change(screen.getByLabelText(en.vehicles.form.modelName), { target: { value: 'Focus' } })
    fireEvent.change(screen.getByLabelText(en.vehicles.form.modelYear), { target: { value: '2020' } })
    fireEvent.change(screen.getByLabelText(en.vehicles.form.odometer('mi')), { target: { value: '10000' } })
    fireEvent.click(screen.getByRole('button', { name: en.common.register }))

    await waitFor(() => expect(registerVehicle).toHaveBeenCalled())
    expect(vi.mocked(registerVehicle).mock.calls[0][0].odometer).toBe(16093)
  })

  it('주행거리 칸의 상한은 화면 단위로 — 마일이면 200만 km 를 마일로 내림', () => {
    renderPage({
      unitSystem: 'MPG_US',
      f: createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'MPG_US', currency: 'KRW' }),
    })
    const input = screen.getByLabelText(/현재 주행거리/) as HTMLInputElement
    expect(input.max).toBe('1242742')
  })

  it('같은 번호판이면 그 문구, 입력은 남는다', async () => {
    vi.mocked(registerVehicle).mockRejectedValue(new ApiError(409, '중복', { code: 'PLATE_DUPLICATE' }))
    renderPage()
    fillKorean()
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    expect((await screen.findByRole('alert')).textContent).toBe('이미 등록하신 차량 번호입니다.')
    expect((screen.getByLabelText('차량 번호') as HTMLInputElement).value).toBe('12가3456')
    expect((screen.getByRole('button', { name: '등록' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('취소는 목록으로', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.getByTestId('where').textContent).toBe('/vehicles')
  })
})
