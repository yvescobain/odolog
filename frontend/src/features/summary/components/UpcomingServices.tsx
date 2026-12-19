import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import type { HomeData, UpcomingService } from '@/features/summary/api/types'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { useI18n } from '@/shared/i18n/I18nContext'
import type { I18nValue } from '@/shared/i18n/I18nContext'
import { serviceTypeName } from '@/features/maintenance/components/serviceTypeName'

/** 홈 맨 위. 어떤 정비를 언제 해야 하는지 차량을 가로질러 급한 순 */
export function UpcomingServices({ data }: { data: HomeData }) {
  const i18n = useI18n()
  const { t, f } = i18n
  const { upcoming, upcomingTotal, vehicles } = data
  // 비었을 때 갈 곳. 한 대면 그 차, 여러 대면 목록
  const emptyTarget = vehicles.length === 1 ? `/vehicles/${vehicles[0].id}` : '/vehicles'
  const unrecorded = vehicles.filter((line) => line.maintenanceCount === 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.home.upcoming.title}</CardTitle>
        <CardDescription>{t.home.upcoming.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {upcoming.length === 0 ? (
          <div className="flex flex-col items-start gap-4">
            <p className="text-caption text-muted-foreground">{t.home.upcoming.empty}</p>
            <Button size="sm" variant="secondary" render={<Link to={emptyTarget} />}>
              {t.home.upcoming.emptyAction}
            </Button>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {upcoming.map((item) => (
                <li key={`${item.vehicleId}-${item.type}-${item.customTypeName ?? ''}`} className="py-4 first:pt-0 last:pb-0">
                  <Link
                    to={`/vehicles/${item.vehicleId}`}
                    className="flex items-center justify-between gap-4 transition-opacity duration-200 ease-apple hover:opacity-70"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="text-body font-medium text-strong">
                          {serviceTypeName(t, item.type, item.customTypeName)}
                        </span>
                        {/* 차량 상세의 다음 정비 카드와 같은 배지 */}
                        {item.overdue && (
                          <span className="shrink-0 rounded-full border border-strong/30 px-2 py-0.5 text-unit font-medium text-strong">
                            {t.maintenance.next.overdue}
                          </span>
                        )}
                        {item.dueSoon && (
                          <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-unit text-muted-foreground">
                            {t.maintenance.next.dueSoon}
                          </span>
                        )}
                      </p>
                      {/* 자르지 않음. 폰에서 다음 날짜가 말줄임에 가려졌음 */}
                      <p className="text-caption tabular-nums text-muted-foreground">
                        <span className="break-all">{item.vehicleName}</span> · {describeNext(item, i18n)}
                      </p>
                    </div>

                    <div className="flex max-w-[45%] items-center gap-2">
                      <p
                        className={`text-right text-caption tabular-nums ${
                          item.overdue ? 'font-medium text-strong' : 'text-foreground'
                        }`}
                      >
                        {describeRemaining(item, i18n)}
                      </p>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {upcomingTotal > upcoming.length && (
              <p className="mt-5 text-caption text-muted-foreground">
                {t.home.upcoming.more(f.count(upcomingTotal - upcoming.length))}
              </p>
            )}
          </>
        )}

        {/* 정비 기록이 없는 차는 목록에 안 나와 잊히기 쉬움. 전부 없을 때는 위 빈 안내가 같은 말 */}
        {upcoming.length > 0 && unrecorded.length > 0 && (
          <div className="mt-5 flex flex-col gap-2 border-t border-border pt-5">
            <p className="text-caption text-muted-foreground">{t.home.upcoming.noRecords(f.count(unrecorded.length))}</p>
            <div className="flex flex-wrap gap-2">
              {unrecorded.map((line) => (
                <Button key={line.id} size="sm" variant="secondary" render={<Link to={`/vehicles/${line.id}`} />}>
                  {line.manufacturer} {line.modelName}
                  <span className="text-muted-foreground">{line.plateNumber}</span>
                </Button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/** 다음 시점. 주행거리·날짜 중 있는 것 */
function describeNext(item: UpcomingService, { t, f }: I18nValue) {
  const parts: string[] = []
  if (item.nextOdometer !== null) parts.push(f.distance(item.nextOdometer))
  if (item.nextDate !== null) parts.push(f.date(item.nextDate))
  const next = t.home.upcoming.next(parts.map((part) => part.replaceAll(' ', '\u00a0')).join(t.maintenance.next.or))
  if (item.estimatedDate === null) return next
  return `${next} · ${t.maintenance.next.estimated(f.date(item.estimatedDate)).replaceAll(' ', '\u00a0')}`
}

/** 남은(지난) 양. 지났으면 지난 기준만, 아니면 둘 다 "또는" 으로 */
function describeRemaining(item: UpcomingService, { t, f }: I18nValue) {
  const km = item.remainingKm
  const days = item.remainingDays

  if (item.overdue) {
    const parts: string[] = []
    if (km !== null && km < 0) parts.push(f.distance(-km))
    if (days !== null && days < 0) parts.push(duration(-days, t, f))
    // 딱 그 값·그 날이면 지남이지만 지난 양이 0
    return parts.length === 0 ? t.home.upcoming.dueToday : t.home.upcoming.over(parts.join(' · '))
  }

  // 예상 날은 거리 대신이 아니라 거리 옆의 보조. 오른쪽 "남음" 은 판정 기준만
  const parts: string[] = []
  if (km !== null) parts.push(f.distance(km))
  if (days !== null) parts.push(duration(days, t, f))
  return t.home.upcoming.left(parts.join(t.maintenance.next.or))
}

/** 날 수를 읽기 쉬운 단위로. 2주 미만은 일, 두 달 미만은 주, 2년 미만은 개월 */
function duration(days: number, t: I18nValue['t'], f: I18nValue['f']) {
  if (days < 14) return t.home.upcoming.days(f.count(days))
  if (days < 60) return t.home.upcoming.weeks(f.count(Math.round(days / 7)))
  if (days < 730) return t.home.upcoming.months(f.count(Math.round(days / 30.44)))
  return t.home.upcoming.years(f.count(Math.floor(days / 365)))
}
