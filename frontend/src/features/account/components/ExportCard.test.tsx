import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ExportCard } from '@/features/account/components/ExportCard'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'
import { todayString } from '@/shared/lib/format'

vi.mock('@/features/account/api/endpoints', () => ({ exportAccount: vi.fn(), restoreAccount: vi.fn() }))
const { exportAccount } = await import('@/features/account/api/endpoints')

describe('ExportCard', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })
  beforeEach(() => {
    vi.mocked(exportAccount).mockReset()
    URL.createObjectURL = vi.fn(() => 'blob:odolog')
    URL.revokeObjectURL = vi.fn()
  })

  it('받은 JSON 을 Blob 으로 만들어 오늘 날짜 이름으로 내려받고, URL 은 다 쓴 뒤 푼다', async () => {
    vi.mocked(exportAccount).mockResolvedValue({ vehicles: [] } as never)
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe(`odolog-${todayString('Asia/Seoul')}.json`)
      expect(this.href).toBe('blob:odolog')
    })
    renderWithProviders(<ExportCard />)

    fireEvent.click(screen.getByRole('button', { name: 'JSON 내려받기' }))

    await waitFor(() => expect(click).toHaveBeenCalled())
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob
    expect(blob.type).toBe('application/json')
    expect(JSON.parse(await blob.text())).toEqual({ vehicles: [] })
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:odolog'))
  })

  it('실패하면 알리고 파일을 만들지 않는다', async () => {
    vi.mocked(exportAccount).mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<ExportCard />)

    fireEvent.click(screen.getByRole('button', { name: 'JSON 내려받기' }))

    expect((await screen.findByRole('alert')).textContent).toBe('내보내기에 실패했습니다.')
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('가져오기도 같은 카드 안에 있다', () => {
    renderWithProviders(<ExportCard />)
    expect(screen.getByText('JSON 가져오기')).toBeTruthy()
  })
})
