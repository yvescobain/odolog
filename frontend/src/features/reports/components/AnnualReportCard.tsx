import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { annualReportQuery } from '@/features/reports/api/annualReportQuery'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { useI18n } from '@/shared/i18n/I18nContext'
import { todayString } from '@/shared/lib/format'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { ErrorText, Skeleton } from '@/shared/ui/state'

/** 차량 상세에서 리포트로 가는 자리. 기록이 있는 해와 올해를 버튼으로 */
export function AnnualReportCard({ vehicleId }: { vehicleId: string }) {
  const { t, timeZone } = useI18n()
  const thisYear = Number(todayString(timeZone).slice(0, 4))
  const { data, isPending, error } = useQuery(annualReportQuery(vehicleId, thisYear))

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.reports.cardTitle}</CardTitle>
        <CardDescription>{t.reports.cardDescription}</CardDescription>
      </CardHeader>
      <CardContent>
        {isPending && <Skeleton className="h-8 w-40" />}
        {error !== null && <ErrorText message={errorMessage(error, t, t.reports.loadFailed)} />}
        {data !== undefined && (
          <div className="flex flex-wrap gap-2">
            {data.years.map((year) => (
              <Button
                key={year}
                size="sm"
                variant="secondary"
                render={<Link to={`/vehicles/${vehicleId}/report?year=${year}`} />}
                // 다른 화면으로 가는 것. 안 적으면 낭독기가 버튼으로 읽음
                role="link"
                aria-label={t.reports.openYear(year)}
              >
                {t.reports.year(year)}
              </Button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
