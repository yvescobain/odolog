import { cleanup, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HomePage } from '@/app/HomePage'
import type { AuthContextValue } from '@/features/auth/context/AuthContext'
import type { UserResponse } from '@/features/auth/api/types'
import type { HomeData } from '@/features/summary/api/types'
import { ApiError } from '@/shared/api/client'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

// 캔버스 그림이라 jsdom 에서 못 그림
vi.mock('@/shared/ui/companion', () => ({ Companion: () => null }))

let auth: Partial<AuthContextValue> = {}
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/app/LandingPage', () => ({ LandingPage: () => <p>소개 화면</p> }))
vi.mock('@/features/summary/components/Dashboard', () => ({
  Dashboard: ({ nickname, data }: { nickname: string; data: HomeData }) => (
    <p>
      통계 {nickname} {data.vehicleCount}
    </p>
  ),
}))
vi.mock('@/features/summary/api/endpoints', () => ({ fetchSummary: vi.fn() }))

const { fetchSummary } = await import('@/features/summary/api/endpoints')
const me = { email: 'me@odolog.com', nickname: '수인' } as UserResponse

function LoginProbe() {
  return <pre data-testid="state">{JSON.stringify(useLocation().state)}</pre>
}

function renderHome(path = '/') {
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        {['/', '/en', '/ja', '/zh'].map((at) => (
          <Route
            key={at}
            path={at}
            element={
              <>
                <p data-testid="at">{at}</p>
                <HomePage />
              </>
            }
          />
        ))}
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('HomePage — 홈의 세 얼굴', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.mocked(fetchSummary).mockReset()
  })

  it('세션 복구 중에는 소개 화면을 깜빡이지 않는다', () => {
    auth = { user: null, loading: true, sessionEnded: false, endedEmail: null }
    renderHome()
    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.queryByText('소개 화면')).toBeNull()
  })

  it('비로그인은 소개 화면, 요약을 묻지 않는다', () => {
    auth = { user: null, loading: false, sessionEnded: false, endedEmail: null }
    renderHome()
    expect(screen.getByText('소개 화면')).toBeTruthy()
    expect(fetchSummary).not.toHaveBeenCalled()
  })

  it('쓰던 중 세션이 끊겼으면 소개 대신 이유를 알리는 로그인 화면', () => {
    auth = { user: null, loading: false, sessionEnded: true, endedEmail: 'me@odolog.com' }
    renderHome()
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '')).toEqual({
      from: '/',
      notice: 'sessionEnded',
      owner: 'me@odolog.com',
    })
  })

  it('차가 0대면 첫 차량 등록 권유', async () => {
    auth = { user: me, loading: false, sessionEnded: false, endedEmail: null }
    vi.mocked(fetchSummary).mockResolvedValue({ vehicleCount: 0 } as HomeData)
    renderHome()
    expect(await screen.findByText('아직 등록된 차량이 없습니다')).toBeTruthy()
    expect(screen.getByText('첫 차량 등록하기').closest('a')?.getAttribute('href')).toBe('/vehicles/new')
  })

  it('한 대 이상이면 통계, 닉네임과 받은 요약을 넘긴다', async () => {
    auth = { user: me, loading: false, sessionEnded: false, endedEmail: null }
    vi.mocked(fetchSummary).mockResolvedValue({ vehicleCount: 2 } as HomeData)
    renderHome()
    expect(await screen.findByText('통계 수인 2')).toBeTruthy()
  })

  it('요약을 못 받으면 머리말은 남기고 오류 문구', async () => {
    auth = { user: me, loading: false, sessionEnded: false, endedEmail: null }
    vi.mocked(fetchSummary).mockRejectedValue(new TypeError('Failed to fetch'))
    renderHome()
    expect((await screen.findByRole('alert')).textContent).toBe('차고 정보를 불러오지 못했습니다.')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('수인님의 차고')
  })

  it('서버 오류 코드는 그 코드의 문구로', async () => {
    auth = { user: me, loading: false, sessionEnded: false, endedEmail: null }
    vi.mocked(fetchSummary).mockRejectedValue(
      new ApiError(500, '내부 사정', { code: 'SERVER_ERROR' }),
    )
    renderHome()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).not.toContain('내부 사정')
    expect(alert.textContent).toBe('서버에서 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  })
})

describe('HomePage 끊긴 주소를 모를 때', () => {
  afterEach(cleanup)

  it('끊긴 계정 주소가 없으면 owner 없이 로그인 화면으로', () => {
    auth = { user: null, loading: false, sessionEnded: true, endedEmail: null }
    renderHome()
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '')).toEqual({ from: '/', notice: 'sessionEnded' })
  })
})

describe('소개 화면의 언어별 주소', () => {
  const guest = { user: null, loading: false, sessionEnded: false, endedEmail: null }
  const at = () => screen.getByTestId('at').textContent
  beforeEach(() => {
    auth = guest
    localStorage.clear()
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it("고른 적 없는 영어 브라우저가 '/' 를 직접 열면 옮기지 않는다 — 검색 로봇이 한국어를 읽게", () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US')
    renderHome('/')
    expect(at()).toBe('/')
  })

  it("고른 언어가 있으면 '/' 에서 그 언어로", () => {
    localStorage.setItem('odolog-language', 'JA')
    renderHome('/')
    expect(at()).toBe('/ja')
  })

  it('직접 연 /en 은 고른 언어보다 먼저, 서버가 보낸 /en(#auto)은 고른 언어로', () => {
    localStorage.setItem('odolog-language', 'KO')
    renderHome('/en')
    expect(at()).toBe('/en')
    cleanup()
    renderHome('/en#auto')
    expect(at()).toBe('/')
  })

  it("회원이 /en 을 열면 '/' 의 홈으로", async () => {
    auth = { ...guest, user: me }
    vi.mocked(fetchSummary).mockResolvedValue({ vehicleCount: 2 } as HomeData)
    renderHome('/en')
    expect(await screen.findByText('통계 수인 2')).toBeTruthy()
    expect(at()).toBe('/')
  })
})
