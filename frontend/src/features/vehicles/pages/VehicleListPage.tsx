import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/shared/ui/base/button'
import { PaintChip } from '@/shared/ui/paint-chip'
import { Companion } from '@/shared/ui/companion'
import { useCompanionLook } from '@/shared/ui/companion-look'
import { GaugeMark } from '@/shared/ui/mark'
import { Pagination } from '@/shared/ui/pagination'
import { Page } from '@/shared/ui/layout/page'
import { ErrorText, Skeleton } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { queryKeys } from '@/shared/api/queryKeys'
import { paintName } from '@/features/vehicles/paintName'
import { paintOf } from '@/shared/lib/paint'
import type { Paint } from '@/shared/lib/paint'
import { usePageInRange } from '@/shared/lib/hooks/usePageInRange'
import { useShownPage } from '@/shared/lib/hooks/useShownPage'
import { fetchVehicles } from '@/features/vehicles/api/endpoints'

export function VehicleListPage() {
  const { t, f } = useI18n()
  const [page, setPage] = useState(0)

  // 쪽을 넘기는 동안은 앞 쪽을 그대로(placeholderData). 떠나면 버림(홈과 같은 이유)
  const { data, isPending, isPlaceholderData, isError, error: queryError, refetch } = useQuery({
    queryKey: queryKeys.vehicleList(page),
    queryFn: () => fetchVehicles(page),
    placeholderData: keepPreviousData,
    gcTime: 0,
  })
  usePageInRange(data ?? null, setPage)
  const { shown, changePage, error } = useShownPage({
    page,
    setPage,
    data,
    isPlaceholderData,
    isError,
    error: queryError,
    refetch,
  })

  if (isPending && shown === undefined) {
    return <VehicleListSkeleton />
  }

  // 오류·빈 상태도 머리말(h1) 유지. 버튼은 빈 상태 안의 하나만
  // 받아 둔 목록이 있으면 오류만 위에 덧붙임. 페이지 이동 실패로 목록이 통째로 사라지지 않게
  if (shown === undefined || shown.totalElements === 0) {
    return (
      <Page eyebrow={t.eyebrows.garage} title={t.vehicles.list.title}>
        {error !== null ? <ErrorText message={errorMessage(error, t, t.vehicles.list.loadFailed)} /> : <EmptyGarage />}
      </Page>
    )
  }

  // 색을 고른 차가 하나라도 있을 때만 견본 열을 둠
  const showsPaint = shown.items.some((vehicle) => paintOf(vehicle) !== null)

  return (
    <Page
      eyebrow={t.eyebrows.garage}
      title={t.vehicles.list.title}
      // 대수는 설명에. 제목 길이 고정
      description={t.vehicles.list.count(f.count(shown.totalElements))}
      action={
        // render: 버튼 스타일을 Link 에. button 안 a 금지
        <Button size="sm" render={<Link to="/vehicles/new" />}>
          {t.vehicles.list.register}
        </Button>
      }
    >
      {/* 목록과 페이지 이동 한 덩어리 */}
      <div className="flex flex-col gap-10">
        {error !== null && <ErrorText message={errorMessage(error, t, t.vehicles.list.loadFailed)} />}
        {/* 카드 대신 괘선 행. 번호판·주행거리 세로 정렬로 여러 대 비교. 첫 행 위 괘선은 머리말 기준선이 대신 */}
        <ul>
          {shown.items.map((vehicle) => (
            <li key={vehicle.id} className="border-b border-border">
              <Link
                to={`/vehicles/${vehicle.id}`}
                // 행 전체가 판정 영역
                // 호버는 둥근 면. before: 호버·포커스 때 왼쪽 안쪽의 3px 캡슐 표식. 포커스 외곽선 대신
                className="group relative -mx-3 flex items-center rounded-xl outline-none gap-4 px-3 py-5 transition-colors duration-200 ease-apple sm:-mx-4 sm:gap-10 sm:px-4 sm:py-7 before:absolute before:top-4 before:bottom-4 before:left-0 before:w-[3px] before:rounded-full before:origin-top before:scale-y-0 before:bg-strong before:transition-transform before:duration-300 before:ease-apple hover:bg-wash hover:before:scale-y-100 focus-visible:before:scale-y-100"
              >
                {showsPaint && <RowPaint paint={paintOf(vehicle)} />}

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p className="truncate text-eyebrow text-muted-foreground uppercase">
                    {vehicle.plateNumber}
                  </p>
                  {/* flex-wrap: 좁으면 배지가 다음 줄로. 배지에 밀려 이름이 0 폭이 되지 않게 */}
                  <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="min-w-0 max-w-full truncate text-section text-strong">
                      {vehicle.manufacturer} {vehicle.modelName}
                    </span>
                    {/* 지난 정비 표시. 빨강 대신 테두리(NextServiceCard 참고) */}
                    {vehicle.overdueServiceCount !== null && vehicle.overdueServiceCount > 0 && (
                      <span className="shrink-0 rounded-full border border-strong/30 px-2 py-0.5 text-unit font-medium text-strong">
                        {t.vehicles.overdue(f.count(vehicle.overdueServiceCount))}
                      </span>
                    )}
                    {vehicle.dueSoonServiceCount !== null && vehicle.dueSoonServiceCount > 0 && (
                      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-unit text-muted-foreground">
                        {t.vehicles.dueSoon(f.count(vehicle.dueSoonServiceCount))}
                      </span>
                    )}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {vehicle.modelYear === null
                      ? t.vehicles.unknownYear
                      : t.vehicles.modelYear(vehicle.modelYear)}
                    {/* 공유받은 차는 주인을 같이. 지울 수 없는 차라는 것을 목록에서 먼저 말함 */}
                    {vehicle.ownerNickname !== null && ` · ${t.shares.sharedBy(vehicle.ownerNickname)}`}
                    {/* 견본은 장식이라 색 이름을 낭독기에 따로 */}
                    {paintOf(vehicle) !== null && (
                      <span className="sr-only">{` · ${paintName(t, paintOf(vehicle))}`}</span>
                    )}
                  </p>
                </div>

                {/* 수치는 오른쪽 끝, tabular-nums */}
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {/* 행마다 같은 이름표는 소음. 숫자 + km 로 충분하고 이름은 낭독기에만 */}
                  <p className="text-figure tabular-nums text-strong">
                    <span className="sr-only">{t.eyebrows.odometer} </span>
                    {f.distanceNumber(vehicle.odometer)}
                    <span className="ml-1.5 text-caption tracking-normal text-muted-foreground">
                      {f.distanceUnit}
                    </span>
                  </p>
                </div>

                {/* 2px 이동만 */}
                <ChevronRight className="size-4 shrink-0 text-faint transition-transform duration-200 ease-apple group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>

        <Pagination
          page={shown.page}
          totalPages={shown.totalPages}
          hasNext={shown.hasNext}
          onChange={changePage}
        />
      </div>
    </Page>
  )
}

/** 실제 목록과 같은 높이 확보. 도착 시 흔들림 방지 */
function VehicleListSkeleton() {
  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-12 w-56" />
      </div>
      <div className="border-t border-border">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="border-b border-border py-7">
            <Skeleton className="h-12" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** 빈 상태 */
function EmptyGarage() {
  const { t } = useI18n()
  // 캐릭터를 숨긴 사람에게는 마크
  const hidden = useCompanionLook().shape === 'NONE'

  return (
    // 위 괘선은 머리말 기준선이 대신. 둘이면 두 줄로 겹쳐 보임
    <div className="flex flex-col items-center gap-7 border-b border-border px-5 py-20 text-center sm:gap-8 sm:px-8 sm:py-32">
      {hidden ? <GaugeMark className="size-10 text-muted-foreground" /> : <Companion mood="awake" size={96} />}

      <div className="flex max-w-sm flex-col gap-2">
        <p className="text-section text-strong">{t.vehicles.list.emptyTitle}</p>
        <p className="text-caption leading-relaxed text-muted-foreground">
          {t.vehicles.list.emptyBody}
        </p>
      </div>

      <Button render={<Link to="/vehicles/new" />}>{t.vehicles.list.registerFirst}</Button>
    </div>
  )
}

/** 행 맨 앞의 견본. 색을 안 고른 차는 빈 고리. 이름의 왼쪽 줄이 행마다 어긋나지 않게 */
function RowPaint({ paint }: { paint: Paint | null }) {
  if (paint !== null) return <PaintChip color={paint} className="size-6 sm:-mr-4 sm:size-7" />
  return <span aria-hidden="true" className="size-6 shrink-0 rounded-full border border-border sm:-mr-4 sm:size-7" />
}
