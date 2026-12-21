import { useState } from 'react'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { RegionForm } from '@/features/account/components/RegionForm'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

vi.mock('@/features/account/api/endpoints', () => ({ updateProfile: vi.fn() }))
const auth = { replaceUser: vi.fn() }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))
const { updateProfile } = await import('@/features/account/api/endpoints')

const me: UserResponse = {
  email: 'me@odolog.com',
  nickname: '나',
  language: 'KO',
  timeZone: 'Asia/Seoul',
  currency: 'KRW',
  unitSystem: 'KM_PER_L',
  reminderEmail: false,
}

const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement
const save = () => fireEvent.click(screen.getByRole('button', { name: '저장' }))

describe('RegionForm', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(updateProfile).mockReset()
    auth.replaceUser.mockReset()
  })

  it('지금 설정이 골라져 있고, 언어는 네 개다', () => {
    renderWithProviders(<RegionForm user={me} />)
    expect(select('언어').value).toBe('KO')
    expect(select('단위').value).toBe('KM_PER_L')
    expect(select('통화').value).toBe('KRW')
    expect(select('시간대').value).toBe('Asia/Seoul')
    expect(select('언어').options).toHaveLength(4)
    expect(select('단위').options).toHaveLength(4)
  })

  it('목록에 없는 지금 값(UTC 같은)도 앞에 붙여 고른 채로', () => {
    renderWithProviders(<RegionForm user={{ ...me, timeZone: 'Etc/Unknown' }} />)
    expect(select('시간대').value).toBe('Etc/Unknown')
    expect(select('시간대').options[0].value).toBe('Etc/Unknown')
  })

  it('통화 목록에 소수 자리가 없는 코드(XAU 등)는 없다', () => {
    renderWithProviders(<RegionForm user={me} />)
    const codes = [...select('통화').options].map((option) => option.value)
    expect(codes).toContain('USD')
    expect(codes).not.toContain('XAU')
  })

  it('바뀐 것이 없으면 보내지 않는다', async () => {
    renderWithProviders(<RegionForm user={me} />)
    save()
    expect(await screen.findByText('변경된 내용이 없습니다.')).toBeTruthy()
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('바꾼 칸만 보내고 차량 캐시를 버린다 — 합계·지남 판정이 달라져서', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ...me, unitSystem: 'MPG_US', currency: 'USD' })
    const { queryClient } = renderWithProviders(<RegionForm user={me} />)
    queryClient.setQueryData(['vehicles', 'V1', 'fuel', 'summary'], 'old')

    fireEvent.change(select('단위'), { target: { value: 'MPG_US' } })
    fireEvent.change(select('통화'), { target: { value: 'USD' } })
    save()

    expect(await screen.findByText('저장했습니다.')).toBeTruthy()
    expect(updateProfile).toHaveBeenCalledWith({ unitSystem: 'MPG_US', currency: 'USD' })
    expect(auth.replaceUser).toHaveBeenCalled()
    expect(queryClient.getQueryData(['vehicles', 'V1', 'fuel', 'summary'])).toBeUndefined()
  })

  it('헤더에서 언어가 바뀌면 고르는 칸도 따라간다 — 다음 저장이 옛 언어로 되돌리지 않게', async () => {
    let setUser: (user: UserResponse) => void = () => {}
    function Holder() {
      const [user, set] = useState(me)
      setUser = set
      return <RegionForm user={user} />
    }
    renderWithProviders(<Holder />)
    act(() => setUser({ ...me, language: 'EN' }))
    await waitFor(() => expect(select('언어').value).toBe('EN'))
  })

  it('다시 고르기 시작하면 저장 안내를 지운다', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ...me, currency: 'USD' })
    renderWithProviders(<RegionForm user={me} />)
    fireEvent.change(select('통화'), { target: { value: 'USD' } })
    save()
    await screen.findByText('저장했습니다.')

    fireEvent.change(select('통화'), { target: { value: 'JPY' } })
    expect(screen.queryByText('저장했습니다.')).toBeNull()
  })

  it('서버가 거절하면 그 문구', async () => {
    vi.mocked(updateProfile).mockRejectedValue(new ApiError(400, '잘못', { code: 'VALIDATION_FAILED' }))
    renderWithProviders(<RegionForm user={me} />)
    fireEvent.change(select('통화'), { target: { value: 'USD' } })
    save()
    expect((await screen.findByRole('alert')).textContent).toBe('설정을 저장하지 못했습니다.')
  })
})

describe('RegionForm 세부', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })
  beforeEach(() => {
    vi.mocked(updateProfile).mockReset()
    auth.replaceUser.mockReset()
  })

  it('언어·시간대를 바꾸면 그 둘만 보낸다', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ...me, language: 'EN', timeZone: 'Europe/London' })
    renderWithProviders(<RegionForm user={me} />)

    fireEvent.change(select('언어'), { target: { value: 'EN' } })
    fireEvent.change(select('시간대'), { target: { value: 'Europe/London' } })
    save()

    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ language: 'EN', timeZone: 'Europe/London' }))
  })

  it('브라우저가 이름을 모르는 통화는 코드만 두 번', () => {
    vi.spyOn(Intl.DisplayNames.prototype, 'of').mockReturnValue(undefined)
    renderWithProviders(<RegionForm user={me} />)

    const usd = [...select('통화').options].find((option) => option.value === 'USD')!
    expect(usd.textContent).toBe('USD · USD')
  })
})
