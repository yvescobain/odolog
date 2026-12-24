import { Suspense, lazy } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, useLocation, useNavigationType } from 'react-router'

import { useAuth } from '@/features/auth/context/AuthContext'
import { LandingPage } from '@/app/LandingPage'
import { isPrerendered, preferredLanding } from '@/app/landingPaths'
import { DashboardSkeleton } from '@/features/summary/components/DashboardSkeleton'
import { fetchSummary } from '@/features/summary/api/endpoints'
import { Button } from '@/shared/ui/base/button'
import { Companion } from '@/shared/ui/companion'
import { useCompanionLook } from '@/shared/ui/companion-look'
import { GaugeMark } from '@/shared/ui/mark'
import { Page } from '@/shared/ui/layout/page'
import { ErrorText, LoadingText } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { queryKeys } from '@/shared/api/queryKeys'

// 통계 화면(차트 포함)은 로그인 뒤에만. 소개 화면만 보는 첫 방문자가 받지 않게
const Dashboard = lazy(() =>
  import('@/features/summary/components/Dashboard').then((m) => ({ default: m.Dashboard })),
)

/**
 * '/' 의 세 얼굴: 비로그인 → 소개, 0대 → 등록 권유, 1대 이상 → 통계
 * 소개는 언어마다 주소가 있음(/en·/ja·/zh). 갈림만 여기. 통계 화면은 features/summary
 */
export function HomePage() {
  const { user, loading, sessionEnded, endedEmail } = useAuth()
  const { pathname, hash } = useLocation()
  const navigationType = useNavigationType()

  // 세션 복구 전 판단 금지. 소개 화면 깜빡임 방지. 이미 그려진 소개 화면으로 열렸으면 그대로 이어감
  if (loading && !isPrerendered) {
    return <LoadingText className="justify-center py-24" />
  }

  // 쓰던 중 세션이 끊겼으면 소개 화면 대신 이유를 알리는 로그인 화면으로(ProtectedRoute 와 같은 안내)
  if (user === null && sessionEnded) {
    return <Navigate to="/login" replace state={{ from: '/', notice: 'sessionEnded', owner: endedEmail ?? undefined }} />
  }

  if (user === null) {
    const elsewhere = preferredLanding(pathname, hash, navigationType !== 'POP')
    return elsewhere === undefined ? <LandingPage /> : <Navigate to={elsewhere} replace />
  }

  // 회원의 홈은 '/' 하나
  if (pathname !== '/') return <Navigate to="/" replace />

  return <SignedInHome nickname={user.nickname} />
}

function SignedInHome({ nickname }: { nickname: string }) {
  const { t } = useI18n()
  // 떠나면 버림. 다시 올 때마다 새로 읽어 다른 화면에서 바뀐 기록이 옛 숫자로 먼저 보이지 않게
  const { data, isPending, error } = useQuery({ queryKey: queryKeys.summary(), queryFn: fetchSummary, gcTime: 0 })

  if (isPending) {
    return <DashboardSkeleton />
  }

  // 오류도 머리말(h1) 유지
  if (error !== null) {
    return (
      <Page eyebrow={t.eyebrows.overview} title={t.home.title(nickname)}>
        <ErrorText message={errorMessage(error, t, t.home.loadFailed)} />
      </Page>
    )
  }

  if (data === undefined || data.vehicleCount === 0) {
    return <EmptyGarage />
  }

  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard data={data} nickname={nickname} />
    </Suspense>
  )
}

/** 로그인 + 차량 0대. 앱을 시작하는 자리의 문구 */
function EmptyGarage() {
  const { t } = useI18n()
  // 캐릭터를 숨긴 사람에게는 마크
  const hidden = useCompanionLook().shape === 'NONE'

  return (
    <Page eyebrow={t.eyebrows.garage} title={t.home.empty.title} description={t.home.empty.description}>
      {/* 위 괘선은 머리말 기준선이 대신. 둘이면 두 줄로 겹쳐 보임 */}
      <div className="flex flex-col items-center gap-7 border-b border-border px-5 py-20 text-center sm:gap-8 sm:px-8 sm:py-32">
        {hidden ? <GaugeMark className="size-10 text-muted-foreground" /> : <Companion mood="awake" size={96} />}

        <div className="flex max-w-sm flex-col gap-2">
          <p className="text-section text-strong">{t.home.empty.heading}</p>
          <p className="text-caption leading-relaxed text-muted-foreground">{t.home.empty.body}</p>
        </div>

        <Button render={<Link to="/vehicles/new" />}>{t.home.empty.registerFirst}</Button>
      </div>
    </Page>
  )
}
