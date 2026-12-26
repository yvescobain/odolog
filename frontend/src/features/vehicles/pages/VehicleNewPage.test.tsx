import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { VehicleResponse } from '@/features/vehicles/api/types'
import { VehicleNewPage } from '@/features/vehicles/pages/VehicleNewPage'
import { ApiError } from '@/shared/api/client'
import { createFormatter } from '@/shared/lib/format'
import { pickOnWheel, renderWithProviders } from '@/shared/lib/renderWithProviders'
import { en } from '@/shared/i18n/messages/en'

vi.mock('@/features/vehicles/api/endpoints', () => ({ registerVehicle: vi.fn() }))
// 그림은 자기 시험과 E2E 가 봄. 여기서는 어떤 종류·색으로 놓이는지만
vi.mock('@/features/vehicles/components/CarStage', () => ({
  CarStage: ({ bodyType, color }: { bodyType: string; color: string | null }) => <p>차 그림 {bodyType} {String(color)}</p>,
}))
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
      customColor: null,
      powertrain: 'COMBUSTION',
      fuelType: null,
      bodyType: null,
    })
  })

  it('모델명을 적으면 짐작한 종류의 차가 나타나고, 모르는 이름이면 고르라고 말한다', () => {
    renderPage()
    expect(screen.getByText('모델명을 적으면 차가 나타납니다.')).toBeTruthy()
    fillKorean()
    expect(screen.getByText('차 그림 SEDAN null')).toBeTruthy()
    expect(screen.getByLabelText('차 종류').textContent).toContain('자동 (세단)')
    fireEvent.change(screen.getByLabelText('모델명'), { target: { value: '붕붕이' } })
    expect(screen.queryByText(/^차 그림 [A-Z]/)).toBeNull()
    expect(screen.getByText(/모델명으로는 어떤 차인지 알 수 없습니다/)).toBeTruthy()
  })

  it('직접 고른 종류가 짐작을 이기고, 그 값과 색으로 그리고 보낸다', async () => {
    vi.mocked(registerVehicle).mockResolvedValue({ id: 'VEH000000001' } as VehicleResponse)
    renderPage()
    fillKorean()
    pickOnWheel('차 종류', '해치백')
    fireEvent.click(screen.getByLabelText('파랑'))
    expect(screen.getByText('차 그림 HATCHBACK BLUE')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(registerVehicle).toHaveBeenCalled())
    expect(vi.mocked(registerVehicle).mock.calls[0][0].bodyType).toBe('HATCHBACK')
  })

  it('직접 고른 색은 그림에 바로 입히고 customColor 로 보낸다', async () => {
    vi.mocked(registerVehicle).mockResolvedValue({ id: 'VEH000000001' } as VehicleResponse)
    renderPage()
    fillKorean()
    fireEvent.change(screen.getByLabelText('색상판에서 고르기'), { target: { value: '#1f8a8c' } })
    expect(screen.getByText(/^차 그림 [A-Z]+ #1F8A8C$/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(registerVehicle).toHaveBeenCalled())
    expect(vi.mocked(registerVehicle).mock.calls[0][0]).toMatchObject({ color: null, customColor: '#1F8A8C' })
  })

  it('고른 동력과 색을 함께 보낸다', async () => {
    vi.mocked(registerVehicle).mockResolvedValue({ id: 'VEH000000001' } as VehicleResponse)
    renderPage()
    fillKorean()
    pickOnWheel('동력', '전기')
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
