import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'

import type { HomeData } from '@/features/summary/api/types'
import { describeRemaining, renewalName } from '@/features/renewals/components/renewalText'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { useI18n } from '@/shared/i18n/I18nContext'

/** 모든 차량의 날짜로 돌아오는 일. 일정이 하나도 없으면 그리지 않음(빈 카드는 소음) */
export function UpcomingRenewals({ data }: { data: HomeData }) {
  const i18n = useI18n()
  const { t, f } = i18n
  const { renewals, renewalTotal } = data

  if (renewals.length === 0) {
    return null
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.home.renewals.title}</CardTitle>
        <CardDescription>{t.home.renewals.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {renewals.map((item) => (
            <li key={item.renewalId} className="py-4 first:pt-0 last:pb-0">
              <Link
                to={`/vehicles/${item.vehicleId}`}
                className="flex items-center justify-between gap-4 transition-opacity duration-200 ease-apple hover:opacity-70"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-body font-medium text-strong">{renewalName(item, i18n)}</span>
                    {/* 다가오는 정비와 같은 배지 */}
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
                  <p className="text-caption tabular-nums text-muted-foreground">
                    <span className="break-all">{item.vehicleName}</span> ·{' '}
                    {t.renewals.due(f.date(item.dueDate)).replaceAll(' ', '\u00a0')}
                  </p>
                </div>

                <div className="flex max-w-[45%] items-center gap-2">
                  {/* keep-all: 중국어·일본어가 "2" 와 "周" 사이에서 갈리지 않게, 띄어쓰기에서만 줄바꿈 */}
                  <p
                    className={`text-right text-caption tabular-nums [word-break:keep-all] ${
                      item.overdue ? 'font-medium text-strong' : 'text-foreground'
                    }`}
                  >
                    {describeRemaining(item.remainingDays, i18n)}
                  </p>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {renewalTotal > renewals.length && (
          <p className="mt-5 text-caption text-muted-foreground">
            {t.home.renewals.more(f.count(renewalTotal - renewals.length))}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
