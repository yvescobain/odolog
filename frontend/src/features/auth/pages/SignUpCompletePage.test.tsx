import { cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SignUpCompletePage } from '@/features/auth/pages/SignUpCompletePage'
import { ApiError } from '@/shared/api/client'
import { keepDraftLook, readDraftLook } from '@/shared/ui/companion-look'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

const auth = { completeSignUp: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({
  useAuth: () => auth,
}))

function renderPage(entry = '/signup/complete?token=token123') {
  renderWithProviders(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/signup/complete" element={<SignUpCompletePage />} />
        <Route path="/vehicles" element={<p>차량 목록</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function submit() {
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'password1234' } })
  fireEvent.change(screen.getByLabelText('비밀번호 확인'), { target: { value: 'password1234' } })
  fireEvent.change(screen.getByLabelText('닉네임'), { target: { value: '나' } })
  fireEvent.click(screen.getByRole('button', { name: '가입 완료' }))
}

describe('SignUpCompletePage — 메일 링크로 가입 마치기', () => {
  afterEach(cleanup)

  beforeEach(() => {
    auth.completeSignUp.mockReset().mockResolvedValue(undefined)
  })

  it('링크의 토큰과 지금 화면의 설정으로 가입하고 차량 목록으로 간다', async () => {
    renderPage()
    submit()

    expect(await screen.findByText('차량 목록')).toBeTruthy()
    expect(auth.completeSignUp).toHaveBeenCalledWith(
      expect.objectContaining({ token: 'token123', password: 'password1234', nickname: '나', language: 'KO' }),
    )
  })

  it('소개 화면에서 꾸민 캐릭터를 함께 보내고 지운다 — 안 만졌으면 보내지 않음', async () => {
    keepDraftLook({ shape: 'CAT', color: 'ORANGE' })
    renderPage()
    submit()
    await screen.findByText('차량 목록')
    expect(auth.completeSignUp).toHaveBeenLastCalledWith(
      expect.objectContaining({ companionShape: 'CAT', companionColor: 'ORANGE' }),
    )
    expect(readDraftLook()).toBeNull()
    cleanup()

    renderPage()
    submit()
    await screen.findByText('차량 목록')
    expect(auth.completeSignUp.mock.lastCall?.[0]).not.toHaveProperty('companionShape')
  })

  it('확인란이 다르면 보내지 않고 알린다', async () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'password1234' } })
    fireEvent.change(screen.getByLabelText('비밀번호 확인'), { target: { value: 'password1235' } })
    fireEvent.change(screen.getByLabelText('닉네임'), { target: { value: '나' } })
    fireEvent.click(screen.getByRole('button', { name: '가입 완료' }))

    expect(await screen.findByText('비밀번호가 서로 다릅니다.')).toBeTruthy()
    expect(auth.completeSignUp).not.toHaveBeenCalled()
  })

  it('만료·사용된 링크면 폼 대신 다시 가입하기로 안내한다', async () => {
    auth.completeSignUp.mockRejectedValue(
      new ApiError(401, 'expired', { code: 'SIGNUP_LINK_INVALID', message: 'expired' }),
    )
    renderPage()
    submit()

    expect(await screen.findByText('다시 가입하기')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '가입 완료' })).toBeNull()
  })

  it('토큰 없이 들어오면 처음부터 안내만 보인다', () => {
    renderPage('/signup/complete')

    expect(screen.getByText('다시 가입하기')).toBeTruthy()
  })
})

describe('SignUpCompletePage 실패', () => {
  afterEach(cleanup)

  it('그 사이 같은 주소로 가입을 마쳤으면(409) 폼을 남기고 그 문구', async () => {
    auth.completeSignUp.mockReset().mockRejectedValue(new ApiError(409, '중복', { code: 'EMAIL_DUPLICATE' }))
    renderPage()
    submit()

    expect((await screen.findByRole('alert')).textContent).toBe('이미 가입된 이메일입니다.')
    expect(screen.getByRole('button', { name: '가입 완료' })).toHaveProperty('disabled', false)
  })

  it('연결이 끊기면 기본 실패 문구', async () => {
    auth.completeSignUp.mockReset().mockRejectedValue(new TypeError('Failed to fetch'))
    renderPage()
    submit()

    expect((await screen.findByRole('alert')).textContent).toBe('가입을 마치지 못했습니다.')
  })
})
