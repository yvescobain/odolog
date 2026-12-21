import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CustomServiceType } from '@/features/maintenance/api/types'
import { CustomServiceTypes } from '@/features/maintenance/components/CustomServiceTypes'
import { ApiError } from '@/shared/api/client'
import { createFormatter } from '@/shared/lib/format'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/maintenance/api/endpoints', () => ({
  fetchCustomServiceTypes: vi.fn(),
  createCustomServiceType: vi.fn(),
  updateCustomServiceType: vi.fn(),
  deleteCustomServiceType: vi.fn(),
}))
const api = await import('@/features/maintenance/api/endpoints')

const dashcam: CustomServiceType = { id: 'TYPE00000001', name: '블랙박스 점검', intervalKm: 40000, intervalMonths: 12 }
const miles = {
  unitSystem: 'MPG_US' as const,
  f: createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'MPG_US', currency: 'KRW' }),
}

function renderTypes(overrides = {}, path = '/me') {
  return renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <CustomServiceTypes />
    </MemoryRouter>,
    overrides,
  )
}

describe('CustomServiceTypes', () => {
  afterEach(cleanup)
  beforeEach(() => {
    for (const fn of Object.values(api)) vi.mocked(fn as () => unknown).mockReset()
  })

  it('비었으면 예시를 든 안내', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([])
    renderTypes()
    expect(await screen.findByText(/아직 만든 종류가 없습니다/)).toBeTruthy()
  })

  it('이름과 주기를 "거리 · 개월마다" 로, 한쪽만 있으면 그것만', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([
      dashcam,
      { id: 'TYPE00000002', name: '벨트', intervalKm: null, intervalMonths: 24 },
    ])
    renderTypes()
    const km = createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' }).distance(40000)
    expect(await screen.findByText(`${km} · 12개월마다`)).toBeTruthy()
    expect(screen.getByText('24개월마다')).toBeTruthy()
  })

  it('주기를 하나도 안 적으면 보내지 않고 알린다', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([])
    renderTypes()
    fireEvent.click(await screen.findByRole('button', { name: '종류 추가' }))
    fireEvent.change(screen.getByLabelText('이름'), { target: { value: '와이퍼 고무' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    expect((await screen.findByRole('alert')).textContent).toBe('주기를 주행거리나 개월 중 하나 이상 적어 주세요.')
    expect(api.createCustomServiceType).not.toHaveBeenCalled()
  })

  it('만들면 차량 캐시를 버리고 목록을 다시 읽는다 — 이름이 기록·다음 정비에 실려서', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([])
    vi.mocked(api.createCustomServiceType).mockResolvedValue(dashcam)
    const { queryClient } = renderTypes()
    queryClient.setQueryData(['vehicles', 'V1', 'maintenance'], 'old')
    fireEvent.click(await screen.findByRole('button', { name: '종류 추가' }))
    fireEvent.change(screen.getByLabelText('이름'), { target: { value: '블랙박스 점검' } })
    fireEvent.change(screen.getByLabelText('기간 주기 (개월)'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() =>
      expect(api.createCustomServiceType).toHaveBeenCalledWith({ name: '블랙박스 점검', intervalKm: null, intervalMonths: 12 }),
    )
    await waitFor(() => expect(api.fetchCustomServiceTypes).toHaveBeenCalledTimes(2))
    expect(queryClient.getQueryData(['vehicles', 'V1', 'maintenance'])).toBeUndefined()
  })

  it('마일 사용자가 거리 칸을 손대지 않고 저장하면 저장된 km 를 그대로 보낸다', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([dashcam])
    vi.mocked(api.updateCustomServiceType).mockResolvedValue(dashcam)
    renderTypes(miles)

    fireEvent.click(await screen.findByRole('button', { name: '블랙박스 점검 수정' }))
    expect((screen.getByLabelText('주행거리 주기 (mi)') as HTMLInputElement).value).toBe('24855')
    fireEvent.change(screen.getByLabelText('기간 주기 (개월)'), { target: { value: '6' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() =>
      expect(api.updateCustomServiceType).toHaveBeenCalledWith('TYPE00000001', {
        name: '블랙박스 점검',
        intervalKm: 40000,
        intervalMonths: 6,
      }),
    )
  })

  it('거리 칸을 고치면 화면 단위에서 km 로 바꿔 보낸다', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([dashcam])
    vi.mocked(api.updateCustomServiceType).mockResolvedValue(dashcam)
    renderTypes(miles)

    fireEvent.click(await screen.findByRole('button', { name: '블랙박스 점검 수정' }))
    fireEvent.change(screen.getByLabelText('주행거리 주기 (mi)'), { target: { value: '10000' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() => expect(vi.mocked(api.updateCustomServiceType).mock.calls[0][1].intervalKm).toBe(16093))
  })

  it('같은 이름이면 그 문구, 폼은 열린 채', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([])
    vi.mocked(api.createCustomServiceType).mockRejectedValue(
      new ApiError(409, '중복', { code: 'SERVICE_TYPE_DUPLICATE' }),
    )
    renderTypes()
    fireEvent.click(await screen.findByRole('button', { name: '종류 추가' }))
    fireEvent.change(screen.getByLabelText('이름'), { target: { value: '블랙박스 점검' } })
    fireEvent.change(screen.getByLabelText('기간 주기 (개월)'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    expect((await screen.findByRole('alert')).textContent).toBe('이미 같은 이름의 정비 종류가 있습니다.')
    expect(screen.getByLabelText('이름')).toBeTruthy()
  })

  it('지우기는 기록이 기타로 남는다고 알린 뒤, 열린 그 종류의 폼을 닫는다', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([dashcam])
    vi.mocked(api.deleteCustomServiceType).mockResolvedValue(undefined)
    renderTypes()

    fireEvent.click(await screen.findByRole('button', { name: '블랙박스 점검 수정' }))
    fireEvent.click(screen.getByRole('button', { name: '블랙박스 점검 삭제' }))
    expect((await screen.findByRole('alertdialog')).textContent).toContain('기타로 남습니다')
    await answerDialog('삭제')

    await waitFor(() => expect(api.deleteCustomServiceType).toHaveBeenCalledWith('TYPE00000001'))
    await waitFor(() => expect(screen.queryByLabelText('이름')).toBeNull())
  })

  it('지우기 실패는 알린다', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([dashcam])
    vi.mocked(api.deleteCustomServiceType).mockRejectedValue(new TypeError('Failed to fetch'))
    renderTypes()

    fireEvent.click(await screen.findByRole('button', { name: '블랙박스 점검 삭제' }))
    await answerDialog('삭제')

    expect((await screen.findByRole('alert')).textContent).toBe('정비 종류를 지우지 못했습니다.')
  })

  it('#service-types 로 왔으면 목록을 받은 뒤 이 자리로 스크롤', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([dashcam])
    renderTypes({}, '/me#service-types')

    await waitFor(() => expect(scroll).toHaveBeenCalledWith({ block: 'start' }))
  })
})

describe('CustomServiceTypes 세부', () => {
  afterEach(cleanup)
  beforeEach(() => {
    for (const fn of Object.values(api)) vi.mocked(fn as () => unknown).mockReset()
  })

  it('목록을 못 받으면 불러오기 실패', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockRejectedValue(new TypeError('Failed to fetch'))
    renderTypes()

    expect((await screen.findByRole('alert')).textContent).toBe('정비 종류를 불러오지 못했습니다.')
  })

  it('지우기를 취소하면 보내지 않는다', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([dashcam])
    renderTypes()

    fireEvent.click(await screen.findByRole('button', { name: '블랙박스 점검 삭제' }))
    await answerDialog('취소')

    expect(api.deleteCustomServiceType).not.toHaveBeenCalled()
  })

  it('다른 종류를 지우면 열어 둔 폼은 남는다. 새 종류 폼도', async () => {
    const belt = { id: 'TYPE00000002', name: '구동 벨트', intervalKm: 40000, intervalMonths: null }
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([dashcam, belt])
    vi.mocked(api.deleteCustomServiceType).mockResolvedValue(undefined)
    renderTypes()

    fireEvent.click(await screen.findByRole('button', { name: '블랙박스 점검 수정' }))
    fireEvent.click(screen.getByRole('button', { name: '구동 벨트 삭제' }))
    await answerDialog('삭제')
    await waitFor(() => expect(api.deleteCustomServiceType).toHaveBeenCalledWith('TYPE00000002'))
    expect(screen.getByLabelText<HTMLInputElement>('이름').value).toBe('블랙박스 점검')

    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    fireEvent.click(screen.getByRole('button', { name: '종류 추가' }))
    fireEvent.click(screen.getByRole('button', { name: '구동 벨트 삭제' }))
    await answerDialog('삭제')
    await waitFor(() => expect(api.deleteCustomServiceType).toHaveBeenCalledTimes(2))
    expect(screen.getByLabelText<HTMLInputElement>('이름').value).toBe('')
  })

  it('주기를 둘 다 비우면 null 로, 개월만 고치면 숫자로 보낸다', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([dashcam])
    vi.mocked(api.updateCustomServiceType).mockResolvedValue(dashcam)
    renderTypes()

    fireEvent.click(await screen.findByRole('button', { name: '블랙박스 점검 수정' }))
    fireEvent.change(screen.getByLabelText(/주행거리 주기/), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText(/기간 주기/), { target: { value: '6' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() =>
      expect(api.updateCustomServiceType).toHaveBeenCalledWith('TYPE00000001', {
        name: '블랙박스 점검',
        intervalKm: null,
        intervalMonths: 6,
      }),
    )
  })

  it('개월이 비어 있던 종류는 빈 칸으로 연다', async () => {
    vi.mocked(api.fetchCustomServiceTypes).mockResolvedValue([{ ...dashcam, intervalMonths: null }])
    renderTypes()

    fireEvent.click(await screen.findByRole('button', { name: '블랙박스 점검 수정' }))
    expect(screen.getByLabelText<HTMLInputElement>(/기간 주기/).value).toBe('')
    expect(screen.getByLabelText<HTMLInputElement>(/주행거리 주기/).value).toBe('40000')
  })
})
