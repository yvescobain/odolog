import { cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { GUIDES, INTERVALS } from '@/app/guide/content'
import { GuidePage } from '@/app/guide/GuidePage'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'
import serviceType from '../../../../src/main/java/com/odolog/app/maintenance/domain/ServiceType.java?raw'

vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }))

const open = (path: string) =>
  renderWithProviders(
    <MemoryRouter>
      <GuidePage guide={GUIDES.find((guide) => guide.path === path)!} />
    </MemoryRouter>,
  )

describe('검색으로 들어온 사람이 읽는 글', () => {
  afterEach(cleanup)

  it('교체 주기표는 앱이 실제로 쓰는 기본값과 같다', () => {
    const value = (text: string) => (text === 'null' ? null : Number(text))
    const server = [...serviceType.matchAll(/^ {4}([A-Z_]+)\((\w+), (\w+)\)/gm)]
      .map(([, type, km, months]) => [type, value(km), value(months)])
      .filter(([type]) => type !== 'OTHER')
    expect(server.length).toBeGreaterThan(10)
    expect(INTERVALS).toEqual(server)
  })

  it('표에 종류와 두 기준을 보이고, 없는 기준은 줄표', () => {
    open('/guide/maintenance-intervals')
    expect(screen.getByRole('row', { name: '엔진오일 5,000km 6개월' })).toBeTruthy()
    expect(screen.getByRole('row', { name: '타이밍 벨트 100,000km —' })).toBeTruthy()
    expect(screen.getByRole('row', { name: '배터리 30,000km 3년' })).toBeTruthy()
  })

  it('연비 계산기: 거리 ÷ 양, 가격을 적으면 1km당 기름값', () => {
    open('/guide/fuel-economy')
    fireEvent.change(screen.getByLabelText('달린 거리 (km)'), { target: { value: '500' } })
    expect(screen.getByRole('status').textContent).toContain('—')
    fireEvent.change(screen.getByLabelText('넣은 양 (L)'), { target: { value: '40' } })
    expect(screen.getByText('12.5 km/L')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('1L 가격 (원, 선택)'), { target: { value: '1650' } })
    expect(screen.getByText('1km를 달리는 데 약 132원이 듭니다.')).toBeTruthy()
  })
})
