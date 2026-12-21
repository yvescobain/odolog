import { cleanup, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ProtectedRoute } from '@/app/ProtectedRoute'
import type { AuthContextValue } from '@/features/auth/context/AuthContext'
import type { UserResponse } from '@/features/auth/api/types'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

let auth: Partial<AuthContextValue> = {}
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))

/** 로그인 화면이 받은 state 를 글자로 보여 줌 */
function LoginProbe() {
  const location = useLocation()
  return <pre data-testid="state">{JSON.stringify(location.state)}</pre>
}

function renderAt(path: string) {
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/vehicles/:id" element={<p>차량 상세</p>} />
        </Route>
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

function loginState() {
  return JSON.parse(screen.getByTestId('state').textContent ?? 'null')
}

describe('ProtectedRoute', () => {
  afterEach(cleanup)

  it('세션 복구 중에는 판단하지 않고 불러오는 중', () => {
    auth = { user: null, loading: true, sessionEnded: false, endedEmail: null }
    renderAt('/vehicles/V1')
    expect(screen.getByRole('status').textContent).toContain('불러오는 중')
    expect(screen.queryByTestId('state')).toBeNull()
  })

  it('로그인했으면 그 화면', () => {
    auth = { user: { email: 'me@odolog.com' } as UserResponse, loading: false, sessionEnded: false, endedEmail: null }
    renderAt('/vehicles/V1')
    expect(screen.getByText('차량 상세')).toBeTruthy()
  })

  it('비로그인이면 로그인 화면으로, 돌아올 주소는 쿼리·해시까지', () => {
    auth = { user: null, loading: false, sessionEnded: false, endedEmail: null }
    renderAt('/vehicles/V1?new=fuel#records')
    expect(loginState()).toEqual({ from: '/vehicles/V1?new=fuel#records' })
  })

  it('서버가 세션을 끊었으면 이유와 앞 계정 주소를 함께 넘긴다', () => {
    auth = { user: null, loading: false, sessionEnded: true, endedEmail: 'me@odolog.com' }
    renderAt('/vehicles/V1')
    expect(loginState()).toEqual({ from: '/vehicles/V1', notice: 'sessionEnded', owner: 'me@odolog.com' })
  })
})

describe('ProtectedRoute 끊긴 주소를 모를 때', () => {
  afterEach(cleanup)

  it('끊긴 계정 주소가 없으면 owner 를 싣지 않는다', () => {
    auth = { user: null, loading: false, sessionEnded: true, endedEmail: null }
    renderAt('/vehicles/V1')
    expect(loginState()).toEqual({ from: '/vehicles/V1', notice: 'sessionEnded' })
  })
})
