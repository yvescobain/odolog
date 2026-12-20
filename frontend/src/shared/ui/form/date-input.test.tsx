import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DateInput } from '@/shared/ui/form/date-input'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'
import { todayString } from '@/shared/lib/format'

describe('DateInput 드럼 휠', () => {
  afterEach(cleanup)

  beforeEach(() => {
    // 터치 기기 흉내. 휠이 뜸
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  it('옵션을 탭하면 그 값으로 바뀐다 — 스크롤 없이 고르는 길(화면 낭독기의 두 번 탭)', () => {
    const onChange = vi.fn()
    renderWithProviders(<DateInput id="date" value="2025-10-01" onChange={onChange} />)

    fireEvent.click(screen.getByRole('button'))
    const year = screen.getAllByRole('option').find((option) => option.textContent?.startsWith('2024'))
    fireEvent.click(year!)

    expect(onChange).toHaveBeenCalledWith('2024-10-01')
  })

  it('각 칸이 지금 고른 옵션을 aria-activedescendant 로 가리킨다', () => {
    renderWithProviders(<DateInput id="date" value="2025-10-01" onChange={() => {}} />)

    fireEvent.click(screen.getByRole('button'))

    for (const listbox of screen.getAllByRole('listbox')) {
      const active = document.getElementById(listbox.getAttribute('aria-activedescendant') ?? '')
      expect(active?.getAttribute('aria-selected')).toBe('true')
    }
  })

  it('위아래 화살표로 한 칸씩, 끝에서는 더 가지 않는다 — 다른 키는 무시', () => {
    const onChange = vi.fn()
    renderWithProviders(<DateInput id="date" value="2025-10-01" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button'))

    fireEvent.keyDown(screen.getByRole('listbox', { name: '월' }), { key: 'ArrowDown' })
    expect(onChange).toHaveBeenLastCalledWith('2025-11-01')
    fireEvent.keyDown(screen.getByRole('listbox', { name: '월' }), { key: 'ArrowUp' })
    expect(onChange).toHaveBeenLastCalledWith('2025-09-01')

    onChange.mockClear()
    fireEvent.keyDown(screen.getByRole('listbox', { name: '일' }), { key: 'ArrowUp' })
    fireEvent.keyDown(screen.getByRole('listbox', { name: '일' }), { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('달을 바꿔 그 달에 없는 날이 되면 마지막 날로 — 2월 31일이 생기지 않게', () => {
    const onChange = vi.fn()
    renderWithProviders(<DateInput id="date" value="2025-01-31" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button'))

    const february = screen.getAllByRole('option').find(
      (option) => option.closest('[role="listbox"]')?.getAttribute('aria-label') === '월' && option.textContent?.startsWith('2'),
    )
    fireEvent.click(february!)
    expect(onChange).toHaveBeenCalledWith('2025-02-28')
  })

  it('스크롤이 멈춘 자리(scrollend)의 값으로 확정한다 — 스크롤 도중에는 바꾸지 않는다', () => {
    const onChange = vi.fn()
    renderWithProviders(<DateInput id="date" value="2025-10-01" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button'))
    const day = screen.getByRole('listbox', { name: '일' })

    day.scrollTop = 4 * 40
    fireEvent.scroll(day)
    expect(onChange).not.toHaveBeenCalled()
    day.dispatchEvent(new Event('scrollend'))
    expect(onChange).toHaveBeenCalledWith('2025-10-05')
  })

  it('scrollend 가 없는 브라우저는 마지막 스크롤 뒤 잠깐 기다려 확정한다', () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'onscrollend')
    delete (window as { onscrollend?: unknown }).onscrollend
    vi.useFakeTimers()
    try {
      const onChange = vi.fn()
      renderWithProviders(<DateInput id="date" value="2025-10-01" onChange={onChange} />)
      fireEvent.click(screen.getByRole('button'))
      const day = screen.getByRole('listbox', { name: '일' })

      day.scrollTop = 4 * 40
      fireEvent.scroll(day)
      vi.advanceTimersByTime(60)
      fireEvent.scroll(day)
      vi.advanceTimersByTime(100)
      expect(onChange).not.toHaveBeenCalled()
      vi.advanceTimersByTime(30)
      expect(onChange).toHaveBeenCalledWith('2025-10-05')
    } finally {
      vi.useRealTimers()
      if (descriptor) Object.defineProperty(window, 'onscrollend', descriptor)
    }
  })

  it('버튼은 열림 상태를 알리고, 다시 누르면 닫는다', () => {
    renderWithProviders(<DateInput id="date" value="2025-10-01" onChange={() => {}} />)
    const button = screen.getByRole('button')
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.textContent).toContain('완료')
    fireEvent.click(button)
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('DateInput 데스크톱 칸의 상한', () => {
  afterEach(cleanup)

  beforeEach(() => {
    // 마우스 기기 흉내. 네이티브 date 칸이 뜸
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  it('처음 받은 날짜가 오늘보다 늦으면 그날이 상한 — 안 고친 날짜로 제출이 막히지 않게', () => {
    const { container } = renderWithProviders(<DateInput id="date" value="2999-01-01" onChange={() => {}} />)

    expect(container.querySelector('input')?.max).toBe('2999-01-01')
  })

  it('새 기록(빈 값)은 오늘이 상한', () => {
    const { container } = renderWithProviders(<DateInput id="date" value="" onChange={() => {}} />)

    expect(container.querySelector('input')?.max).toBe(todayString('Asia/Seoul'))
  })
})
