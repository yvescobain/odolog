import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RenewalForm } from '@/features/renewals/components/RenewalForm'
import type { RenewalResponse } from '@/features/renewals/api/types'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/renewals/api/endpoints', () => ({
  registerRenewal: vi.fn(),
  updateRenewal: vi.fn(),
}))

const { registerRenewal, updateRenewal } = await import('@/features/renewals/api/endpoints')

const RENEWAL: RenewalResponse = {
  id: 'renewalAAAAA',
  kind: 'TAX',
  name: null,
  dueDate: '2027-06-30',
  repeatMonths: 12,
  overdue: false,
  dueSoon: false,
  remainingDays: 272,
}

describe('RenewalForm', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(registerRenewal).mockReset().mockResolvedValue(RENEWAL)
    vi.mocked(updateRenewal).mockReset().mockResolvedValue(RENEWAL)
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  it('종류를 고르면 흔한 반복이 채워지고, 직접 고친 반복은 그대로 둔다', () => {
    renderWithProviders(<RenewalForm vehicleId="vehicle00001" renewal={null} onSaved={() => {}} onCancel={() => {}} />)
    const repeat = screen.getByLabelText(/반복/)

    expect(repeat).toHaveProperty('value', '12')
    fireEvent.change(screen.getByLabelText('종류'), { target: { value: 'INSPECTION' } })
    expect(repeat).toHaveProperty('value', '24')

    fireEvent.change(repeat, { target: { value: '6' } })
    fireEvent.change(screen.getByLabelText('종류'), { target: { value: 'TAX' } })
    expect(repeat).toHaveProperty('value', '6')
  })

  it('기타는 이름이 필수이고, 반복을 비우면 한 번뿐으로 보낸다', async () => {
    const onSaved = vi.fn()
    renderWithProviders(<RenewalForm vehicleId="vehicle00001" renewal={null} onSaved={onSaved} onCancel={() => {}} />)

    fireEvent.change(screen.getByLabelText('종류'), { target: { value: 'OTHER' } })
    expect(screen.getByLabelText(/이름/)).toHaveProperty('required', true)
    fireEvent.change(screen.getByLabelText(/이름/), { target: { value: '리스 만기' } })
    fireEvent.change(screen.getByLabelText('마감일'), { target: { value: '2028-02-29' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(vi.mocked(registerRenewal).mock.calls[0][1]).toEqual({
      kind: 'OTHER',
      name: '리스 만기',
      dueDate: '2028-02-29',
      repeatMonths: null,
    })
  })

  it('수정은 칸 넷을 통째로 보내고, 빈 이름은 null 이다', async () => {
    const onSaved = vi.fn()
    renderWithProviders(<RenewalForm vehicleId="vehicle00001" renewal={RENEWAL} onSaved={onSaved} onCancel={() => {}} />)

    fireEvent.change(screen.getByLabelText(/반복/), { target: { value: '6' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(vi.mocked(updateRenewal).mock.calls[0]).toEqual([
      'vehicle00001',
      'renewalAAAAA',
      { kind: 'TAX', name: null, dueDate: '2027-06-30', repeatMonths: 6 },
    ])
  })

  it('마감일 칸은 앞날을 받는다', () => {
    renderWithProviders(<RenewalForm vehicleId="vehicle00001" renewal={RENEWAL} onSaved={() => {}} onCancel={() => {}} />)
    const max = screen.getByLabelText('마감일').getAttribute('max') ?? ''
    expect(Number(max.slice(0, 4))).toBeGreaterThan(new Date().getFullYear() + 20)
  })
})

describe('RenewalForm 세부', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.mocked(registerRenewal).mockReset()
    vi.mocked(updateRenewal).mockReset()
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('한 번뿐인 일은 반복 칸이 비어 열린다', () => {
    renderWithProviders(
      <RenewalForm vehicleId="vehicle00001" renewal={{ ...RENEWAL, repeatMonths: null }} onSaved={() => {}} onCancel={() => {}} />,
    )

    expect(screen.getByLabelText<HTMLInputElement>('반복 (개월)').value).toBe('')
  })

  it('저장이 실패하면 폼 안에 알리고 다시 누를 수 있다', async () => {
    vi.mocked(registerRenewal).mockRejectedValue(new TypeError('Failed to fetch'))
    const onSaved = vi.fn()
    renderWithProviders(<RenewalForm vehicleId="vehicle00001" renewal={null} onSaved={onSaved} onCancel={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    expect((await screen.findByRole('alert')).textContent).toBe('일정을 저장하지 못했습니다.')
    expect(screen.getByRole('button', { name: '등록' })).toHaveProperty('disabled', false)
    expect(onSaved).not.toHaveBeenCalled()
  })
})
