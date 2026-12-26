import { cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { SocialSignUpPage } from '@/features/auth/pages/SocialSignUpPage'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'
import { keepDraftLook, readDraftLook } from '@/shared/ui/companion-look'

const auth = { user: null as UserResponse | null, loading: false, completeSocialSignUp: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))

function renderPage(provider: 'kakao' | 'google' = 'kakao') {
  renderWithProviders(
    <MemoryRouter initialEntries={['/signup/kakao']}>
      <Routes>
        <Route path="/signup/kakao" element={<SocialSignUpPage provider={provider} />} />
        <Route path="/login" element={<p>로그인 화면</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function submit() {
  fireEvent.change(screen.getByLabelText('닉네임'), { target: { value: '차주' } })
  fireEvent.click(screen.getByRole('button', { name: '가입 완료' }))
}

describe('SocialSignUpPage — 외부 로그인으로 처음 온 사람', () => {
  afterEach(cleanup)
  beforeEach(() => {
    auth.user = null
    auth.completeSocialSignUp.mockReset().mockResolvedValue(undefined)
  })

  it('닉네임과 지금 화면의 설정, 꾸며 둔 캐릭터를 보낸다', async () => {
    keepDraftLook({ shape: 'CAT', color: 'ORANGE' })
    renderPage()
    submit()

    await vi.waitFor(() => expect(readDraftLook()).toBeNull())
    expect(auth.completeSocialSignUp).toHaveBeenCalledWith('kakao', {
      nickname: '차주', language: 'KO', timeZone: 'Asia/Seoul', currency: 'KRW', unitSystem: 'KM_PER_L',
      companionShape: 'CAT', companionColor: 'ORANGE',
    })
  })

  it('약관 동의 문장이 있다', () => {
    renderPage()
    const hrefs = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(expect.arrayContaining(['/terms', '/privacy']))
  })

  it('카카오 확인이 만료됐으면 폼 대신 다시 로그인하라고', async () => {
    auth.completeSocialSignUp.mockRejectedValue(new ApiError(401, '만료', { code: 'SIGNUP_LINK_INVALID' }))
    renderPage()
    submit()

    expect((await screen.findByRole('alert')).textContent).toBe('카카오 확인이 만료되었습니다. 카카오 로그인을 다시 눌러 주세요.')
    expect(screen.queryByLabelText('닉네임')).toBeNull()
  })

  it('구글이면 구글로 보내고, 만료 안내도 구글로', async () => {
    auth.completeSocialSignUp.mockRejectedValue(new ApiError(401, '만료', { code: 'SIGNUP_LINK_INVALID' }))
    renderPage('google')
    submit()

    expect((await screen.findByRole('alert')).textContent).toBe('구글 확인이 만료되었습니다. 구글 로그인을 다시 눌러 주세요.')
    expect(auth.completeSocialSignUp).toHaveBeenCalledWith('google', expect.objectContaining({ nickname: '차주' }))
  })

  it('다른 실패면 폼을 남기고 그 문구', async () => {
    auth.completeSocialSignUp.mockRejectedValue(new ApiError(409, '중복', { code: 'EMAIL_DUPLICATE' }))
    renderPage()
    submit()

    expect((await screen.findByRole('alert')).textContent).toBe('이미 가입된 이메일입니다.')
    expect(screen.getByRole('button', { name: '가입 완료' })).toHaveProperty('disabled', false)
  })

  it('이미 로그인했으면 폼 대신 로그인 화면이 갈 곳을 정한다', () => {
    auth.user = { email: 'me@odolog.com' } as UserResponse
    renderPage()
    expect(screen.getByText('로그인 화면')).toBeTruthy()
  })
})
