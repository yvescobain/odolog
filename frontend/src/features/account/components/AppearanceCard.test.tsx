import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppearanceCard } from '@/features/account/components/AppearanceCard'
import { ThemeProvider } from '@/shared/theme/ThemeProvider'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

function renderCard(osDark: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('dark') ? osDark : query.includes('reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  renderWithProviders(
    <ThemeProvider>
      <AppearanceCard />
    </ThemeProvider>,
  )
}

describe('AppearanceCard', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })
  beforeEach(() => localStorage.clear())

  it('시스템을 따르면 지금 어느 쪽인지 말한다', () => {
    renderCard(true)
    expect(screen.getByText('기기 설정을 따릅니다. 지금은 다크입니다.')).toBeTruthy()
  })

  it('고르면 고정됐다고 말한다', () => {
    renderCard(false)
    fireEvent.click(screen.getByRole('button', { name: '다크 모드' }))
    expect(screen.getByText('다크로 고정되어 있습니다.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '라이트 모드' }))
    expect(screen.getByText('라이트로 고정되어 있습니다.')).toBeTruthy()
  })
})
