import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SocialSection } from '@/features/account/components/SocialSection'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/auth/api/social', () => ({
  fetchSocialStatus: vi.fn(),
  fetchSocialLink: vi.fn(),
  startSocialLink: vi.fn(),
  unlinkSocial: vi.fn(),
  leaveTo: vi.fn(),
}))
const { fetchSocialStatus, fetchSocialLink, startSocialLink, unlinkSocial, leaveTo } = await import('@/features/auth/api/social')

function Where() {
  const { pathname, search } = useLocation()
  return <i data-testid="where">{pathname + search}</i>
}

function open(entry = '/me', passwordSet = true, provider: 'kakao' | 'google' = 'kakao') {
  renderWithProviders(
    <MemoryRouter initialEntries={[entry]}>
      <Where />
      <SocialSection provider={provider} passwordSet={passwordSet} />
    </MemoryRouter>,
  )
}

async function submit(password: string) {
  fireEvent.change(await screen.findByLabelText('현재 비밀번호'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: '카카오 연결하기' }))
}

describe('SocialSection', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(fetchSocialStatus).mockReset().mockResolvedValue({ enabled: true })
    vi.mocked(fetchSocialLink).mockReset().mockResolvedValue({ linked: false })
    vi.mocked(startSocialLink).mockReset()
    vi.mocked(leaveTo).mockReset()
    vi.mocked(unlinkSocial).mockReset()
  })

  it('비밀번호가 맞으면 카카오로 떠나고, 칸은 비운다', async () => {
    vi.mocked(startSocialLink).mockResolvedValue({ authorizeUrl: 'https://kakao.test/authorize' })
    open()
    await submit('secret')

    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('https://kakao.test/authorize'))
    expect(startSocialLink).toHaveBeenCalledWith('kakao', 'secret')
    await waitFor(() => expect((screen.getByLabelText('현재 비밀번호') as HTMLInputElement).value).toBe(''))
  })

  it('비밀번호가 틀리면 이유를 알리고 떠나지 않는다', async () => {
    vi.mocked(startSocialLink).mockRejectedValue(new ApiError(401, '틀림', { code: 'WRONG_PASSWORD' }))
    open()
    await submit('wrong')

    expect((await screen.findByRole('alert')).textContent).toBe('현재 비밀번호가 올바르지 않습니다.')
    expect(leaveTo).not.toHaveBeenCalled()
  })

  it('연결돼 있으면 버튼 대신 상태를, 방금 연결했으면 그 안내도. 주소에서는 지운다', async () => {
    vi.mocked(fetchSocialLink).mockResolvedValue({ linked: true })
    open('/me?kakao=linked')

    expect(await screen.findByText('카카오계정과 연결되어 있습니다.')).toBeTruthy()
    expect(screen.getByText(/카카오를 연결했습니다/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: '카카오 연결하기' })).toBeNull()
    expect(screen.getByTestId('where').textContent).toBe('/me')
  })

  it.each([
    ['taken', '이 카카오계정은 이미 다른 오도로그 계정과 연결되어 있습니다.'],
    ['busy', '로그인 시도가 너무 많습니다. 10분 뒤 다시 시도해 주세요.'],
    ['failed', '카카오를 연결하지 못했습니다. 다시 시도해 주세요.'],
    ['whatever', '카카오를 연결하지 못했습니다. 다시 시도해 주세요.'],
  ])('돌아온 이유(%s)를 알린다', async (reason, message) => {
    open(`/me?kakao=${reason}`)
    expect((await screen.findByRole('alert')).textContent).toBe(message)
  })

  it('이미 다른 카카오가 연결돼 있었으면 그렇게 알린다', async () => {
    vi.mocked(fetchSocialLink).mockResolvedValue({ linked: true })
    open('/me?kakao=another')
    expect((await screen.findByRole('alert')).textContent).toBe('이 계정은 이미 다른 카카오계정과 연결되어 있습니다.')
  })

  it('취소는 오류가 아니라 안내로', async () => {
    open('/me?kakao=cancelled')
    expect(await screen.findByText('카카오 연결을 취소했습니다.')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('비밀번호를 넣고 끊으면 다시 연결하는 폼과 안내가 나온다. 틀리면 그대로', async () => {
    vi.mocked(fetchSocialLink).mockResolvedValue({ linked: true })
    vi.mocked(unlinkSocial)
      .mockRejectedValueOnce(new ApiError(401, '틀림', { code: 'WRONG_PASSWORD' }))
      .mockResolvedValueOnce(undefined)
    open()
    fireEvent.click(await screen.findByRole('button', { name: '연결 끊기' }))
    const password = screen.getByLabelText('현재 비밀번호')
    fireEvent.change(password, { target: { value: 'secret' } })
    fireEvent.click(screen.getByRole('button', { name: '연결 끊기' }))
    expect((await screen.findByRole('alert')).textContent).toBe('현재 비밀번호가 올바르지 않습니다.')

    fireEvent.click(screen.getByRole('button', { name: '연결 끊기' }))
    expect(await screen.findByText(/카카오 연결을 끊었습니다/)).toBeTruthy()
    expect(unlinkSocial).toHaveBeenLastCalledWith('kakao', 'secret')
    expect(screen.getByRole('button', { name: '카카오 연결하기' })).toBeTruthy()
  })

  it.each([true, false])('비밀번호가 없으면(연결 %s) 폼 대신 먼저 정하라고', async (linked) => {
    vi.mocked(fetchSocialLink).mockResolvedValue({ linked })
    open('/me', false)
    expect(await screen.findByText(/비밀번호가 없어 연결을 바꿀 수 없습니다/)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByLabelText('현재 비밀번호')).toBeNull()
  })

  it('구글은 구글 문구로, 구글 주소에. 카카오의 결과에는 반응하지 않는다', async () => {
    vi.mocked(startSocialLink).mockResolvedValue({ authorizeUrl: 'https://google.test/authorize' })
    open('/me?google=taken', true, 'google')
    expect((await screen.findByRole('alert')).textContent).toBe('이 구글 계정은 이미 다른 오도로그 계정과 연결되어 있습니다.')
    fireEvent.change(screen.getByLabelText('현재 비밀번호'), { target: { value: 'secret' } })
    fireEvent.click(screen.getByRole('button', { name: '구글 연결하기' }))
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('https://google.test/authorize'))
    expect(startSocialLink).toHaveBeenCalledWith('google', 'secret')
    cleanup()

    open('/me?kakao=taken', true, 'google')
    await screen.findByRole('button', { name: '구글 연결하기' })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('서버에 키가 없으면 구역째 없다', async () => {
    vi.mocked(fetchSocialStatus).mockResolvedValue({ enabled: false })
    open()
    await waitFor(() => expect(fetchSocialLink).toHaveBeenCalled())
    expect(screen.queryByText('카카오 로그인')).toBeNull()
  })
})
