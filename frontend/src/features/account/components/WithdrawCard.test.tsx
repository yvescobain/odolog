import { cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WithdrawCard } from '@/features/account/components/WithdrawCard'
import { ApiError } from '@/shared/api/client'
import { answerDialog, renderWithProviders } from '@/shared/lib/renderWithProviders'

const auth = { withdraw: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))

function renderCard() {
  renderWithProviders(
    <MemoryRouter initialEntries={['/me']}>
      <Routes>
        <Route path="/me" element={<WithdrawCard />} />
        <Route path="/" element={<p>첫 화면</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function openAndSubmit(password: string) {
  fireEvent.click(screen.getByRole('button', { name: '회원 탈퇴' }))
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))
}

describe('WithdrawCard', () => {
  afterEach(cleanup)
  beforeEach(() => {
    auth.withdraw.mockReset()
  })

  it('처음에는 안내와 열기 버튼만, 비밀번호 칸이 없다', () => {
    renderCard()
    expect(screen.queryByLabelText('비밀번호')).toBeNull()
  })

  it('열면 비밀번호 칸에 바로 포커스', () => {
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: '회원 탈퇴' }))
    expect(document.activeElement).toBe(screen.getByLabelText('비밀번호'))
  })

  it('성공하면 첫 화면으로', async () => {
    auth.withdraw.mockImplementation(async (_request: unknown, leave: () => void) => leave())
    renderCard()
    openAndSubmit('password1')
    await answerDialog('탈퇴하기')

    expect(await screen.findByText('첫 화면')).toBeTruthy()
    expect(auth.withdraw.mock.calls[0][0]).toEqual({ password: 'password1' })
  })

  it('한 번 더 묻고, 취소하면 탈퇴하지 않고 적은 비밀번호도 그대로', async () => {
    renderCard()
    openAndSubmit('password1')
    expect((await screen.findByRole('alertdialog')).textContent).toContain('정말 탈퇴할까요?')
    await answerDialog('취소')

    expect(auth.withdraw).not.toHaveBeenCalled()
    expect((screen.getByLabelText('비밀번호') as HTMLInputElement).value).toBe('password1')
  })

  it('비밀번호가 틀리면 그 문구, 버튼이 다시 눌린다', async () => {
    auth.withdraw.mockRejectedValue(new ApiError(401, '틀림', { code: 'WRONG_PASSWORD' }))
    renderCard()
    openAndSubmit('wrong')
    await answerDialog('탈퇴하기')

    expect((await screen.findByRole('alert')).textContent).toBe('현재 비밀번호가 올바르지 않습니다.')
    expect((screen.getByRole('button', { name: '탈퇴하기' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('취소하면 입력·오류를 지우고 포커스를 열기 버튼으로', async () => {
    auth.withdraw.mockRejectedValue(new ApiError(401, '틀림', { code: 'WRONG_PASSWORD' }))
    renderCard()
    openAndSubmit('wrong')
    await answerDialog('탈퇴하기')
    await screen.findByRole('alert')

    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '회원 탈퇴' }))

    fireEvent.click(screen.getByRole('button', { name: '회원 탈퇴' }))
    expect((screen.getByLabelText('비밀번호') as HTMLInputElement).value).toBe('')
  })
})
