import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserResponse } from '@/features/auth/api/types'
import { ProfilePage } from '@/features/account/ProfilePage'
import type { InstallState } from '@/shared/lib/install'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

const auth = { user: null as UserResponse | null }
let install: InstallState = 'unavailable'
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/shared/lib/hooks/useInstallState', () => ({ useInstallState: () => install }))
// 구역 안의 카드는 각자 시험이 있다. 여기서는 어느 구역이 어떤 순서로 놓이는지만
vi.mock('@/features/account/components/ProfileForm', () => ({ ProfileForm: () => <p>ProfileForm</p> }))
vi.mock('@/features/account/components/EmailForm', () => ({ EmailForm: () => <p>EmailForm</p> }))
vi.mock('@/features/account/components/PasswordForm', () => ({ PasswordForm: () => <p>PasswordForm</p> }))
vi.mock('@/features/account/components/SocialSection', () => ({ SocialSection: ({ provider }: { provider: string }) => <p>{`SocialSection ${provider}`}</p> }))
vi.mock('@/features/account/components/SetPasswordCard', () => ({
  SetPasswordCard: () => <p>SetPasswordCard</p>,
  PasswordNeeded: () => <p>PasswordNeeded</p>,
}))
vi.mock('@/features/account/components/RegionForm', () => ({ RegionForm: () => <p>RegionForm</p> }))
vi.mock('@/features/account/components/ReminderCard', () => ({ ReminderCard: () => <p>ReminderCard</p> }))
vi.mock('@/features/account/components/AppearanceCard', () => ({ AppearanceCard: () => <p>AppearanceCard</p> }))
vi.mock('@/features/account/components/CompanionForm', () => ({ CompanionForm: () => <p>CompanionForm</p> }))
vi.mock('@/features/account/components/ExportCard', () => ({ ExportCard: () => <p>ExportCard</p> }))
vi.mock('@/features/account/components/WithdrawCard', () => ({ WithdrawCard: () => <p>WithdrawCard</p> }))
vi.mock('@/features/maintenance/components/CustomServiceTypes', () => ({ CustomServiceTypes: () => <p>CustomServiceTypes</p> }))
vi.mock('@/features/account/components/InstallCard', () => ({
  InstallCard: ({ state }: { state: string }) => <p>InstallCard {state}</p>,
}))

const user = { email: 'me@odolog.com', nickname: '수인' } as UserResponse

describe('ProfilePage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    auth.user = user
    install = 'unavailable'
  })

  it('로그인 전이면 아무것도 그리지 않는다(보호 라우트가 먼저 막는다)', () => {
    auth.user = null
    const { container } = renderWithProviders(<ProfilePage />)
    expect(container.textContent).toBe('')
  })

  it('계정 → 주소 → 비밀번호 → 카카오 → 구글 → 언어/단위 → 알림 → 화면 → 정비 종류 → 기록 → 탈퇴 순서', () => {
    renderWithProviders(<ProfilePage />)
    const order = [...document.querySelectorAll('p')].map((p) => p.textContent).filter((text) => /^[A-Z]\w+( kakao| google)?$/.test(text ?? ''))
    expect(order).toEqual([
      'ProfileForm', 'EmailForm', 'PasswordForm', 'SocialSection kakao', 'SocialSection google', 'RegionForm', 'ReminderCard', 'AppearanceCard',
      'CompanionForm',
      'CustomServiceTypes', 'ExportCard', 'WithdrawCard',
    ])
  })

  it('외부 로그인으로만 가입했으면 비밀번호를 묻는 폼 셋 대신 정하는 길을', () => {
    auth.user = { ...user, passwordSet: false }
    renderWithProviders(<ProfilePage />)
    expect(screen.getByText('SetPasswordCard')).toBeTruthy()
    expect(screen.getAllByText('PasswordNeeded')).toHaveLength(2)
    for (const form of ['EmailForm', 'PasswordForm', 'WithdrawCard']) expect(screen.queryByText(form)).toBeNull()
  })

  it('홈 화면 설치 구역은 설치할 길이 있을 때만 — 설치됐거나 못 하면 숨김', () => {
    renderWithProviders(<ProfilePage />)
    expect(screen.queryByText(/InstallCard/)).toBeNull()
    cleanup()

    install = 'installed'
    renderWithProviders(<ProfilePage />)
    expect(screen.queryByText(/InstallCard/)).toBeNull()
    cleanup()

    install = 'prompt'
    renderWithProviders(<ProfilePage />)
    expect(screen.getByText('InstallCard prompt')).toBeTruthy()
    expect(screen.getByText('홈 화면에 추가')).toBeTruthy()
    cleanup()

    install = 'ios'
    renderWithProviders(<ProfilePage />)
    expect(screen.getByText('InstallCard ios')).toBeTruthy()
  })
})
