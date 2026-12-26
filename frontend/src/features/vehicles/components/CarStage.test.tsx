import { cleanup, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CarStage } from '@/features/vehicles/components/CarStage'
import { ThemeProvider } from '@/shared/theme/ThemeProvider'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

const renderer = vi.hoisted(() => ({ update: vi.fn(), destroy: vi.fn(), create: vi.fn() }))
vi.mock('@/features/vehicles/components/car/carRenderer', () => ({ createCarRenderer: renderer.create }))

const renderStage = (stage: ReactNode) => renderWithProviders(<ThemeProvider>{stage}</ThemeProvider>)

describe('CarStage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never
    renderer.update.mockReset()
    renderer.destroy.mockReset()
    renderer.create.mockReset().mockReturnValue({ update: renderer.update, destroy: renderer.destroy })
  })

  it('이름은 종류와 색, 색을 안 골랐으면 종류만', () => {
    renderStage(<CarStage bodyType="SUV" color="RED" />)
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('SUV, 빨강. 좌우 화살표 키로 돌려 볼 수 있습니다.')
    cleanup()
    renderStage(<CarStage bodyType="SUV" color="#1F8A8C" />)
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('SUV, 직접 고른 색. 좌우 화살표 키로 돌려 볼 수 있습니다.')
    cleanup()
    renderStage(<CarStage bodyType="SUV" color={null} />)
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('SUV. 좌우 화살표 키로 돌려 볼 수 있습니다.')
  })

  it('직접 고른 색을 그대로 차체에', async () => {
    renderStage(<CarStage bodyType="SUV" color="#1F8A8C" />)
    await waitFor(() => expect(renderer.create).toHaveBeenCalled())
    expect(renderer.create.mock.calls[0][1]).toMatchObject({ paint: '#1F8A8C' })
  })

  it('WebGL2 가 없으면 자리째 사라진다', async () => {
    renderer.create.mockReturnValue(null)
    renderStage(<CarStage bodyType="SUV" color={null} />)
    await waitFor(() => expect(screen.queryByRole('img')).toBeNull())
  })

  it('떠나면 만든 만큼 정리한다. 두 번 붙는 개발 모드에서도', async () => {
    const { unmount } = renderStage(
      <StrictMode>
        <CarStage bodyType="VAN" color={null} />
      </StrictMode>,
    )
    await waitFor(() => expect(renderer.create).toHaveBeenCalled())
    expect(renderer.create.mock.calls[0][1]).toMatchObject({ bodyType: 'VAN', dark: expect.any(Boolean) })
    unmount()
    expect(renderer.destroy).toHaveBeenCalledTimes(renderer.create.mock.calls.length)
  })
})
