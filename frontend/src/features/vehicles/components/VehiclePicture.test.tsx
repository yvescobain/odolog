import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { UnreadablePhotoError } from '@/features/photos/components/resizePhoto'
import type { VehicleResponse } from '@/features/vehicles/api/types'
import { VehiclePicture } from '@/features/vehicles/components/VehiclePicture'
import { ApiError } from '@/shared/api/client'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/vehicles/api/endpoints', () => ({
  uploadVehiclePhoto: vi.fn(),
  deleteVehiclePhoto: vi.fn(),
  fetchVehiclePhoto: vi.fn(),
}))
// 캔버스는 jsdom 이 못 그림
vi.mock('@/features/photos/components/resizePhoto', async (original) => ({
  ...(await original<object>()),
  resizePhoto: vi.fn(),
}))
const { uploadVehiclePhoto, deleteVehiclePhoto, fetchVehiclePhoto } = await import('@/features/vehicles/api/endpoints')
const { resizePhoto } = await import('@/features/photos/components/resizePhoto')

const vehicle = { id: 'V1', manufacturer: '현대', modelName: '아반떼', photoId: null } as VehicleResponse
const withPhoto = { ...vehicle, photoId: 'P1' }
const jpeg = new Blob(['jpeg'], { type: 'image/jpeg' })

function open(value: VehicleResponse, editable = true) {
  const onUpdated = vi.fn()
  renderWithProviders(
    <VehiclePicture vehicle={value} editable={editable} onUpdated={onUpdated}>
      <p>차 그림</p>
    </VehiclePicture>,
  )
  return onUpdated
}

function pick() {
  fireEvent.change(screen.getByTestId('vehicle-photo-input'), { target: { files: [new File(['x'], 'car.heic')] } })
}

describe('VehiclePicture', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(uploadVehiclePhoto).mockReset()
    vi.mocked(deleteVehiclePhoto).mockReset()
    vi.mocked(fetchVehiclePhoto).mockReset().mockResolvedValue(jpeg)
    vi.mocked(resizePhoto).mockReset().mockResolvedValue(jpeg)
  })

  it('사진이 없으면 차 그림과 넣기 버튼, 누가 보는지 안내. 사진을 묻지 않는다', () => {
    open(vehicle)
    expect(screen.getByText('차 그림')).toBeTruthy()
    expect(screen.getByRole('button', { name: '내 차 사진 넣기' })).toBeTruthy()
    expect(screen.getByText(/함께 쓰는 사람에게만 보입니다/)).toBeTruthy()
    expect(fetchVehiclePhoto).not.toHaveBeenCalled()
  })

  it('사진이 있으면 그림 대신 사진. 받는 동안에도 그림을 보이지 않는다', async () => {
    open(withPhoto)
    expect(screen.queryByText('차 그림')).toBeNull()
    expect((await screen.findByRole('img', { name: '현대 아반떼 사진' })).getAttribute('src')).toMatch(/^data:image\/jpeg/)
    expect(fetchVehiclePhoto).toHaveBeenCalledWith('V1', 'P1')
    expect(screen.queryByText(/함께 쓰는 사람에게만/)).toBeNull()
  })

  it('사진을 못 받으면 그림과 이유', async () => {
    vi.mocked(fetchVehiclePhoto).mockRejectedValue(new ApiError(0, 'network error'))
    open(withPhoto)
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('차 그림')).toBeTruthy()
  })

  it('고르면 다시 그려 바로 올리고, 고친 차량을 넘긴다', async () => {
    vi.mocked(uploadVehiclePhoto).mockResolvedValue(withPhoto)
    const onUpdated = open(vehicle)
    pick()
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(withPhoto))
    expect(uploadVehiclePhoto).toHaveBeenCalledWith('V1', jpeg)
  })

  it('못 읽는 파일·서버의 거절은 이유를 알리고 그대로 둔다', async () => {
    vi.mocked(resizePhoto).mockRejectedValue(new UnreadablePhotoError())
    const onUpdated = open(vehicle)
    pick()
    expect((await screen.findByRole('alert')).textContent).toMatch(/이 사진을 읽지 못했습니다/)
    expect(uploadVehiclePhoto).not.toHaveBeenCalled()

    vi.mocked(resizePhoto).mockResolvedValue(jpeg)
    vi.mocked(uploadVehiclePhoto).mockRejectedValue(new ApiError(409, 'x', { code: 'PHOTO_TOTAL_LIMIT' }))
    pick()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/계정 하나에 500장까지/))
    expect(onUpdated).not.toHaveBeenCalled()
  })

  it('지우기는 한 번 묻고, 지운 뒤의 차량을 넘긴다', async () => {
    vi.mocked(deleteVehiclePhoto).mockResolvedValue(vehicle)
    const onUpdated = open(withPhoto)
    fireEvent.click(screen.getByRole('button', { name: '사진 지우기' }))
    expect(deleteVehiclePhoto).not.toHaveBeenCalled()
    await answerDialog('삭제')
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(vehicle))
  })

  it('공유받은 차는 보기만', async () => {
    open(withPhoto, false)
    await screen.findByRole('img', { name: '현대 아반떼 사진' })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByTestId('vehicle-photo-input')).toBeNull()
  })
})
