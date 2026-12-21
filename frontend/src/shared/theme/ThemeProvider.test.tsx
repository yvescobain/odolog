import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { THEME_STORAGE_KEY, useTheme } from '@/shared/theme/ThemeContext'
import { ThemeProvider } from '@/shared/theme/ThemeProvider'
import { ThemeToggle } from '@/shared/theme/ThemeToggle'
import { ThemeQuickToggle } from '@/shared/theme/ThemeQuickToggle'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

/** OS 다크 설정과 모션 줄이기를 흉내. change 를 부르면 OS 설정이 바뀐 것 */
function fakeMedia({ dark = false, reduceMotion = true } = {}) {
  const listeners = new Set<() => void>()
  const media = {
    dark,
    change(next: boolean) {
      media.dark = next
      for (const listener of listeners) listener()
    },
  }
  window.matchMedia = vi.fn((query: string) => ({
    get matches() {
      return query.includes('dark') ? media.dark : query.includes('reduced-motion') ? reduceMotion : false
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  })) as unknown as typeof window.matchMedia
  return { media, listeners }
}

function Probe() {
  const { theme, resolved } = useTheme()
  return <p data-testid="theme">{`${theme}/${resolved}`}</p>
}

function renderTheme() {
  renderWithProviders(
    <ThemeProvider>
      <Probe />
      <ThemeToggle />
    </ThemeProvider>,
  )
}

const shown = () => screen.getByTestId('theme').textContent

describe('ThemeProvider', () => {
  afterEach(cleanup)
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    document.head.innerHTML = '<meta name="theme-color" content="">'
  })

  it('저장값이 없으면 시스템, OS 다크면 다크로', () => {
    fakeMedia({ dark: true })
    renderTheme()
    expect(shown()).toBe('system/dark')
  })

  it('저장된 값을 쓰고, 모르는 값은 시스템으로', () => {
    fakeMedia()
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    renderTheme()
    expect(shown()).toBe('dark/dark')
    cleanup()

    localStorage.setItem(THEME_STORAGE_KEY, 'purple')
    renderTheme()
    expect(shown()).toBe('system/light')
  })

  it('고르면 저장하고 html 클래스와 주소창 색을 바꾼다', () => {
    fakeMedia()
    renderTheme()
    fireEvent.click(screen.getByRole('button', { name: '다크 모드' }))

    expect(shown()).toBe('dark/dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#17171a')
    expect(screen.getByRole('button', { name: '다크 모드' }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: '라이트 모드' }))
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#f4f4f6')
  })

  it('시스템일 때만 OS 설정 변경을 따라간다', () => {
    const { media, listeners } = fakeMedia()
    renderTheme()
    act(() => media.change(true))
    expect(shown()).toBe('system/dark')

    fireEvent.click(screen.getByRole('button', { name: '라이트 모드' }))
    expect(listeners.size).toBe(0)
    act(() => media.change(false))
    expect(shown()).toBe('light/light')
  })

  it('저장소가 막혀 있어도 화면은 바뀐다', () => {
    fakeMedia()
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('막힘')
    })
    renderTheme()
    fireEvent.click(screen.getByRole('button', { name: '다크 모드' }))
    expect(shown()).toBe('dark/dark')
    setItem.mockRestore()
  })

  it('모션을 줄이지 않았고 브라우저가 지원하면 원형 전환으로, 시작점은 누른 버튼', () => {
    fakeMedia({ reduceMotion: false })
    const start = vi.fn((commit: () => void) => commit())
    ;(document as unknown as { startViewTransition: typeof start }).startViewTransition = start
    renderTheme()

    fireEvent.click(screen.getByRole('button', { name: '다크 모드' }))

    expect(start).toHaveBeenCalled()
    expect(document.documentElement.style.getPropertyValue('--vt-r')).not.toBe('')
    expect(shown()).toBe('dark/dark')
    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition
  })

  it('밖에서 쓰면 바로 알린다', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderWithProviders(<Probe />)).toThrow('ThemeProvider')
    vi.restoreAllMocks()
  })
})

/** 바깥에서 setTheme 을 부르는 단추. 시작점 없이 */
function NoOrigin() {
  const { setTheme } = useTheme()
  return (
    <button type="button" onClick={() => setTheme('light')}>
      시작점 없이 라이트
    </button>
  )
}

describe('ThemeProvider 세부', () => {
  afterEach(() => {
    cleanup()
    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition
  })
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    document.documentElement.removeAttribute('style')
    document.head.innerHTML = '<meta name="theme-color" content="">'
  })

  it('시작점 없이 원형 전환을 부르면 앞 전환의 좌표를 지운다', () => {
    fakeMedia({ reduceMotion: false })
    const start = vi.fn((commit: () => void) => commit())
    ;(document as unknown as { startViewTransition: typeof start }).startViewTransition = start
    document.documentElement.style.setProperty('--vt-r', '10px')
    renderWithProviders(
      <ThemeProvider>
        <Probe />
        <NoOrigin />
      </ThemeProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: '시작점 없이 라이트' }))

    expect(start).toHaveBeenCalled()
    expect(document.documentElement.style.getPropertyValue('--vt-r')).toBe('')
    expect(shown()).toBe('light/light')
  })

  it('모션 줄이기면 원형 전환을 지원해도 바로 바꾼다', () => {
    fakeMedia({ reduceMotion: true })
    const start = vi.fn()
    ;(document as unknown as { startViewTransition: typeof start }).startViewTransition = start
    renderTheme()

    fireEvent.click(screen.getByRole('button', { name: '다크 모드' }))

    expect(start).not.toHaveBeenCalled()
    expect(shown()).toBe('dark/dark')
  })

  it('좁은 화면 버튼은 지금 보이는 모드의 반대로 — 라이트면 다크로, 다크면 라이트로', () => {
    fakeMedia({ dark: false })
    renderWithProviders(
      <ThemeProvider>
        <Probe />
        <ThemeQuickToggle className="extra" />
      </ThemeProvider>,
    )

    const toDark = screen.getByRole('button', { name: '다크 모드로 바꾸기' })
    expect(toDark.className).toContain('extra')
    fireEvent.click(toDark)
    expect(shown()).toBe('dark/dark')

    fireEvent.click(screen.getByRole('button', { name: '라이트 모드로 바꾸기' }))
    expect(shown()).toBe('light/light')
  })
})
