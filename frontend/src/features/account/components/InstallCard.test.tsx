import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { InstallCard } from '@/features/account/components/InstallCard'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/shared/lib/install', () => ({ promptInstall: vi.fn() }))
const { promptInstall } = await import('@/shared/lib/install')

describe('InstallCard', () => {
  afterEach(cleanup)

  it('브라우저가 설치를 제안하면 설치 버튼, 누르는 동안 막고 끝나면 다시 연다', async () => {
    let finish = () => {}
    vi.mocked(promptInstall).mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    renderWithProviders(<InstallCard state="prompt" />)
    expect(screen.getByText('이 브라우저에서 바로 설치할 수 있습니다.')).toBeTruthy()

    const button = screen.getByRole('button', { name: '설치' }) as HTMLButtonElement
    fireEvent.click(button)
    expect(promptInstall).toHaveBeenCalled()
    await waitFor(() => expect(button.disabled).toBe(true))

    finish()
    await waitFor(() => expect(button.disabled).toBe(false))
  })

  it('iOS 사파리는 버튼 대신 공유 메뉴 안내 — 아이콘에도 이름이 있다', () => {
    renderWithProviders(<InstallCard state="ios" />)
    expect(screen.queryByRole('button', { name: '설치' })).toBeNull()
    expect(screen.getByLabelText('공유')).toBeTruthy()
    expect(document.body.textContent).toContain('홈 화면에 추가')
  })
})
