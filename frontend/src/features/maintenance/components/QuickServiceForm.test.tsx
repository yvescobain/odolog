import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { QuickServiceForm } from '@/features/maintenance/components/QuickServiceForm'
import { todayString } from '@/shared/lib/format'
import { monthsAgo } from '@/shared/ui/form/date-parts'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/maintenance/api/endpoints', () => ({ registerRecord: vi.fn() }))
const { registerRecord } = await import('@/features/maintenance/api/endpoints')

function renderForm(props: Partial<Parameters<typeof QuickServiceForm>[0]> = {}, options = {}) {
  const handlers = { onSaved: vi.fn(), onCancel: vi.fn(), onRecordSaved: vi.fn() }
  renderWithProviders(
    <QuickServiceForm vehicleId="VEH000000001" currentOdometer={45000} {...handlers} {...props} />,
    options,
  )
  return handlers
}

const row = (name: string) => screen.getByRole('group', { name })
const submit = () => fireEvent.click(screen.getByRole('button', { name: '저장' }))

describe('QuickServiceForm', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(registerRecord).mockReset().mockResolvedValue({} as never)
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('하나도 안 고르면 보내지 않고 안내한다', async () => {
    renderForm()
    submit()
    expect((await screen.findByRole('alert')).textContent).toContain('고른 항목이 없습니다')
    expect(registerRecord).not.toHaveBeenCalled()
  })

  it('"몇 달 전"은 오늘에서 그만큼 뺀 날로, 고른 것만 차례로 비용 없이 보낸다', async () => {
    const handlers = renderForm()
    const today = todayString('Asia/Seoul')
    fireEvent.click(within(row('엔진오일')).getByRole('button', { name: '6개월 전' }))
    fireEvent.click(within(row('타이어')).getByRole('button', { name: '1년 전' }))
    submit()

    await waitFor(() => expect(handlers.onSaved).toHaveBeenCalled())
    expect(vi.mocked(registerRecord).mock.calls.map((call) => call[1])).toEqual([
      { type: 'ENGINE_OIL', serviceDate: monthsAgo(today, 6), serviceOdometer: null, cost: null },
      { type: 'TIRE', serviceDate: monthsAgo(today, 12), serviceOdometer: null, cost: null },
    ])
    expect(handlers.onRecordSaved).toHaveBeenCalledTimes(2)
  })

  it('날짜 지정과 그때 주행거리 — 마일이면 km 로 바꿔 보낸다', async () => {
    const handlers = renderForm({}, { unitSystem: 'MPG_US' })
    fireEvent.click(within(row('배터리')).getByRole('button', { name: '날짜 지정' }))
    fireEvent.change(screen.getByLabelText('배터리 · 날짜 지정'), { target: { value: '2025-11-03' } })
    fireEvent.change(screen.getByLabelText(/배터리 그때 주행거리/), { target: { value: '10000' } })
    submit()

    await waitFor(() => expect(handlers.onSaved).toHaveBeenCalled())
    expect(vi.mocked(registerRecord).mock.calls[0][1]).toMatchObject({ serviceDate: '2025-11-03', serviceOdometer: 16093 })
  })

  it('적은 주행거리가 크게 뛰면 가장 큰 값으로 한 번만 묻고, 취소하면 보내지 않는다', async () => {
    renderForm()
    fireEvent.click(within(row('엔진오일')).getByRole('button', { name: '3개월 전' }))
    fireEvent.change(screen.getByLabelText(/엔진오일 그때 주행거리/), { target: { value: '450000' } })
    submit()

    expect((await screen.findByRole('alertdialog')).textContent).toContain('450,000')
    await answerDialog('취소')
    expect(registerRecord).not.toHaveBeenCalled()
  })

  it('중간에 실패하면 저장한 건수를 밝히고 그 줄은 모름으로 — 다시 눌러도 두 번 넣지 않는다', async () => {
    vi.mocked(registerRecord).mockResolvedValueOnce({} as never).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const handlers = renderForm()
    fireEvent.click(within(row('엔진오일')).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(within(row('타이어')).getByRole('button', { name: '3개월 전' }))
    submit()

    expect((await screen.findByRole('alert')).textContent).toContain('1건은 저장했고')
    expect(within(row('엔진오일')).getByRole('button', { name: '모름' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(row('타이어')).getByRole('button', { name: '3개월 전' }).getAttribute('aria-pressed')).toBe('true')

    submit()
    await waitFor(() => expect(handlers.onSaved).toHaveBeenCalled())
    expect(vi.mocked(registerRecord).mock.calls.map((call) => call[1].type)).toEqual(['ENGINE_OIL', 'TIRE', 'TIRE'])
  })

  it('취소는 하나라도 저장했으면 저장으로 닫는다 — 부모가 다시 읽게', async () => {
    vi.mocked(registerRecord).mockResolvedValueOnce({} as never).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const handlers = renderForm()
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(handlers.onCancel).toHaveBeenCalledTimes(1)

    fireEvent.click(within(row('엔진오일')).getByRole('button', { name: '3개월 전' }))
    fireEvent.click(within(row('타이어')).getByRole('button', { name: '3개월 전' }))
    submit()
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(handlers.onSaved).toHaveBeenCalled()
    expect(handlers.onCancel).toHaveBeenCalledTimes(1)
  })
})

describe('QuickServiceForm 세부', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(registerRecord).mockReset().mockResolvedValue({} as never)
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('크게 뛴 주행거리도 확인하면 보낸다', async () => {
    const handlers = renderForm()
    fireEvent.click(within(row('엔진오일')).getByRole('button', { name: '3개월 전' }))
    fireEvent.change(screen.getByLabelText(/엔진오일 그때 주행거리/), { target: { value: '450000' } })
    submit()
    await answerDialog('확인')

    await waitFor(() => expect(handlers.onSaved).toHaveBeenCalled())
    expect(vi.mocked(registerRecord).mock.calls[0][1].serviceOdometer).toBe(450000)
  })

  it('첫 줄부터 실패하면 저장 건수 없이 실패 이유만', async () => {
    vi.mocked(registerRecord).mockRejectedValue(new TypeError('Failed to fetch'))
    const handlers = renderForm()
    fireEvent.click(within(row('엔진오일')).getByRole('button', { name: '6개월 전' }))
    submit()

    expect((await screen.findByRole('alert')).textContent).toBe('저장하지 못했습니다.')
    expect(handlers.onRecordSaved).not.toHaveBeenCalled()
    expect(handlers.onSaved).not.toHaveBeenCalled()
  })
})
