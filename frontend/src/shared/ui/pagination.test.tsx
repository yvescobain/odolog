import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '@/shared/lib/renderWithProviders'
import { Pagination } from '@/shared/ui/pagination'

describe('Pagination', () => {
  afterEach(cleanup)

  it('한 장뿐이면 그리지 않는다', () => {
    renderWithProviders(<Pagination page={0} totalPages={1} hasNext={false} onChange={() => {}} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('이전·다음은 지금 쪽에서 한 장씩, 범위 밖으로 넘지 않는다', () => {
    const onChange = vi.fn()
    renderWithProviders(<Pagination page={1} totalPages={3} hasNext onChange={onChange} />)
    expect(screen.getByText('2 / 3')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '이전 페이지' }))
    fireEvent.click(screen.getByRole('button', { name: '다음 페이지' }))

    const [previous, next] = onChange.mock.calls.map(([updater]) => updater as (current: number) => number)
    expect(previous(1)).toBe(0)
    expect(previous(0)).toBe(0)
    expect(next(1)).toBe(2)
    expect(next(2)).toBe(2)
  })

  it('첫 쪽에서는 이전이, 다음이 없으면 다음이 잠긴다', () => {
    renderWithProviders(<Pagination page={0} totalPages={2} hasNext={false} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: '이전 페이지' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: '다음 페이지' })).toHaveProperty('disabled', true)
  })
})
