import { Component, Suspense, lazy } from 'react'
import type { ReactNode } from 'react'
import { WifiOff } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router'

import { LanguageMenuPlaceholder } from '@/app/layout/LanguageTrigger'
import { useAuth } from '@/features/auth/context/AuthContext'
import { useI18n } from '@/shared/i18n/I18nContext'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { useOnline } from '@/shared/lib/hooks/useOnline'
import { useScrolled } from '@/shared/lib/hooks/useScrolled'
import { ThemeQuickToggle } from '@/shared/theme/ThemeQuickToggle'
import { ThemeToggle } from '@/shared/theme/ThemeToggle'
import { Button } from '@/shared/ui/base/button'
import { cn } from '@/shared/ui/cn'
import { GaugeMark } from '@/shared/ui/mark'

// 메뉴는 팝업 위치 계산 라이브러리를 끌고 와서 첫 번들 밖으로. 받는 동안은 같은 모양의 자리 버튼
const LanguageMenu = lazy(() => import('@/app/layout/LanguageMenu').then((m) => ({ default: m.LanguageMenu })))

/** 메뉴 조각을 못 받아도 헤더 전체가 깨지지 않게. 자리 버튼만 남김 */
class LanguageMenuBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/**
 * 위에 떠 있는 유리 캡슐. 바닥색 80% + 흐림, 화면 가장자리에서 떨어져 내용 폭에 맞춤
 * 밑으로 내용이 지나가므로 글자는 strong·foreground 만(muted 는 대비 부족)
 */
export function Header() {
  const { user, logout } = useAuth()
  const { t } = useI18n()
  const dialog = useDialog()
  const navigate = useNavigate()
  const location = useLocation()
  const online = useOnline()
  const scrolled = useScrolled()

  // 로그인·가입 화면에서는 로그인 버튼 숨김
  const onAuthPage = location.pathname === '/login' || location.pathname === '/signup'

  // 서버 세션을 못 끊었으면 로그인 상태 그대로 두고 알림. 공용 PC 에서 로그아웃된 줄 알고 떠나지 않게
  async function handleLogout() {
    try {
      await logout(() => navigate('/login', { replace: true }))
    } catch {
      void dialog.alert(t.header.logoutFailed)
    }
  }

  return (
    // 바깥은 투명한 여백. 캡슐 폭은 본문 폭(--page-width)에서 본문 좌우 여백만큼 안쪽
    <header className="sticky top-0 z-50 print:hidden px-3 pt-3 sm:px-5 sm:pt-4 lg:px-7">
      {/* 캡슐 위 틈을 배경색으로 덮고 캡슐 아래로 옅어지는 띠. 없으면 스크롤한 글자가 화면 맨 위 틈에 잘려 보임
          맨 위에서는 덮을 글자가 없어 숨김 */}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 -z-10 h-[calc(100%+1rem)] bg-linear-to-b from-background from-60% to-transparent transition-opacity duration-200 ease-apple',
          !scrolled && 'opacity-0',
        )}
      />
      <div className="glass mx-auto flex h-14 max-w-[calc(var(--page-width)-2rem)] items-center justify-between gap-3 rounded-full border border-border bg-glass-bar pr-2 pl-5 shadow-glass sm:h-16 sm:pr-3 sm:pl-6">
        {/* 로고는 로그인 여부와 무관하게 항상 홈 */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 transition-opacity duration-200 ease-apple hover:opacity-70"
        >
          <GaugeMark />
          {/* 로그인 뒤 360px 미만은 마크만. 테마·언어·닉네임·로그아웃이 한 줄에 들어가게(이름은 낭독기에 남김) */}
          <span
            className={cn(
              'text-body font-semibold tracking-[-0.03em] text-strong',
              user !== null && 'max-[359px]:sr-only',
            )}
          >
            {t.app.name}
          </span>
        </Link>

        <div className="flex min-w-0 items-center gap-1.5">
          {/*
            넓은 화면은 세 칸 토글, 좁은 화면은 반대 모드로 바꾸는 버튼 하나(세 칸은 폭이 모자람)
            로그인 전에도 표시
          */}
          <ThemeToggle className="hidden shrink-0 sm:flex" />
          <ThemeQuickToggle className="shrink-0 sm:hidden" />

          {/* 로그인 전후 같은 자리. 전에는 브라우저에, 뒤에는 계정 설정에 저장 */}
          <LanguageMenuBoundary fallback={<LanguageMenuPlaceholder className="shrink-0" />}>
            <Suspense fallback={<LanguageMenuPlaceholder className="shrink-0" />}>
              <LanguageMenu className="shrink-0" />
            </Suspense>
          </LanguageMenuBoundary>

          {user === null && !onAuthPage && (
            <Button variant="ghost" size="sm" className="shrink-0 text-foreground" render={<Link to="/login" />}>
              {t.header.login}
            </Button>
          )}

          {user !== null && (
            <>
              {/* 닉네임 폭 제한. 로그아웃 버튼 밀림 방지. 좁으면 줄어들되 사라지지는 않게(내 정보로 가는 길), 넓은 화면은 더 보임 */}
              <Button variant="ghost" size="sm" className="max-w-24 min-w-14 shrink text-foreground sm:max-w-40" render={<Link to="/me" />}>
                <span className="min-w-0 truncate">{user.nickname}</span>
              </Button>
              <Button variant="ghost" size="sm" className="shrink-0 text-foreground" onClick={handleLogout}>
                {t.header.logout}
              </Button>
            </>
          )}
        </div>
      </div>

      {/*
        오프라인 안내. 조회가 실패하지 않고 멈추므로 버튼이 안 먹는 것처럼 보이지 않게
        상자는 늘 두고 글만 바꿈. 처음부터 있던 status 라야 읽어 줌
      */}
      <div role="status" className="flex justify-center">
        {!online && (
          // 캡슐 아래 작은 유리 알약. 밑으로 내용이 지나가므로 글자는 foreground
          <p className="glass mt-2 flex items-center gap-2 rounded-full border border-border bg-glass-bar px-4 py-2 text-caption text-foreground shadow-glass">
            <WifiOff className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            {t.header.offline}
          </p>
        )}
      </div>
    </header>
  )
}
