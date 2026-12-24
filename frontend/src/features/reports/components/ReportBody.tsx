import type { ReactNode } from 'react'

import { describeRemaining } from '@/features/maintenance/components/remainingText'
import { serviceTypeName } from '@/features/maintenance/components/serviceTypeName'
import type { AnnualReport, ServiceLine } from '@/features/reports/api/types'
import { MonthlyCostChart } from '@/features/summary/components/charts/HomeCharts'
import { energyWord } from '@/features/summary/components/energyWord'
import { useI18n } from '@/shared/i18n/I18nContext'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/base/card'

/** 모르는 값. 0 과 구분 */
const UNKNOWN = '—'

/** 리포트 본문. 계산은 서버가 끝냄 */
export function ReportBody({ report }: { report: AnnualReport }) {
  const i18n = useI18n()
  const { t, f } = i18n
  const energy = energyWord([report.vehicle], i18n)

  return (
    <div className="flex flex-col gap-8 print:gap-6">
      {report.recordCount === 0 && (
        <p className="text-body text-muted-foreground">{t.reports.empty(report.year)}</p>
      )}

      <CostCard report={report} energy={energy} />

      <div className="print:break-inside-avoid">
        <MonthlyCostChart
          monthly={report.monthly}
          currency={report.currency}
          energy={energy}
          title={t.reports.monthly}
          showTotal={false}
        />
      </div>

      {/* 길면 쪽을 넘어감. 행은 잘리지 않고 표 머리는 쪽마다 되풀이(index.css, thead) */}
      <Card>
        <CardHeader>
          <CardTitle>{t.reports.services}</CardTitle>
        </CardHeader>
        <CardContent>
          {report.services.length === 0 ? (
            <p className="text-caption text-muted-foreground">{t.reports.servicesEmpty}</p>
          ) : (
            <ServiceTable services={report.services} />
          )}
        </CardContent>
      </Card>

      <Card className="print:break-inside-avoid">
        <CardHeader>
          <CardTitle>{t.reports.next}</CardTitle>
          {/* 지난 해의 리포트에서도 오늘 판정이라 날짜를 밝힘 */}
          <CardDescription>{t.reports.nextAsOf(f.date(report.today))}</CardDescription>
        </CardHeader>
        <CardContent>
          {report.nextServices.length === 0 ? (
            <p className="text-caption text-muted-foreground">{t.reports.nextEmpty}</p>
          ) : (
            <ul className="divide-y divide-border">
              {report.nextServices.map((next) => (
                <li
                  key={next.customTypeId ?? next.type}
                  className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0 print:break-inside-avoid"
                >
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-body text-strong">
                      {serviceTypeName(t, next.type, next.customTypeName)}
                    </span>
                    {/* 차량 상세와 같은 표시. 색 대신 대비 */}
                    {next.overdue && (
                      <span className="shrink-0 rounded-full border border-strong/30 px-2 py-0.5 text-unit font-medium text-strong">
                        {t.maintenance.next.overdue}
                      </span>
                    )}
                    {next.dueSoon && (
                      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-unit text-muted-foreground">
                        {t.maintenance.next.dueSoon}
                      </span>
                    )}
                  </span>
                  <span className="text-right text-caption tabular-nums text-foreground">
                    {describeRemaining(next, i18n)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/** 합계와 구성, 거리와 거리당 비용 */
function CostCard({ report, energy }: { report: AnnualReport; energy: string }) {
  const { t, f } = useI18n()
  const { distance, currency } = report
  const total = f.moneyParts(report.totalCost, currency)

  return (
    <Card className="print:break-inside-avoid">
      <CardContent className="flex flex-col gap-8 print:gap-6">
        <div className="flex flex-col gap-3">
          <h2 className="text-caption text-muted-foreground">{t.reports.totalCost}</h2>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-display text-strong">{total.value}</span>
            <span className="text-eyebrow text-muted-foreground uppercase">{total.unit}</span>
          </p>
          {/* 말없이 빼지 않음 */}
          {report.otherCurrencyCount > 0 && (
            <p className="text-caption text-muted-foreground">
              {t.home.otherCurrency(f.count(report.otherCurrencyCount), currency)}
            </p>
          )}
        </div>

        <dl className="grid grid-cols-1 gap-5 border-t border-border pt-6 sm:grid-cols-3">
          <Figure label={energy}>{f.money(report.fuelCost, currency)}</Figure>
          <Figure label={t.reports.maintenance}>{f.money(report.maintenanceCost, currency)}</Figure>
          <Figure label={t.reports.expense}>{f.money(report.expenseCost, currency)}</Figure>
        </dl>

        <dl className="grid grid-cols-1 gap-5 border-t border-border pt-6 sm:grid-cols-3">
          <Figure
            label={t.reports.distance}
            // 전년도 기록부터 잴 수 있어 어디서 어디까지인지 밝힘
            note={
              distance === null
                ? t.reports.distanceUnknown
                : t.reports.distanceRange(f.date(distance.from), f.date(distance.to))
            }
          >
            {distance === null ? UNKNOWN : f.distance(distance.km)}
          </Figure>
          <Figure label={t.reports.costPer(f.distanceUnit)}>
            {distance?.costPerKm == null ? UNKNOWN : f.costPerDistance(distance.costPerKm, currency)}
          </Figure>
        </dl>
      </CardContent>
    </Card>
  )
}

function Figure({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-figure tabular-nums text-strong">{children}</dd>
      {note !== undefined && <dd className="text-caption leading-relaxed text-muted-foreground">{note}</dd>}
    </div>
  )
}

function ServiceTable({ services }: { services: ServiceLine[] }) {
  const { t, f } = useI18n()

  return (
    // 폰은 주행거리를 항목 아래로. 네 칸이면 금액이 화면 밖으로 밀림
    // 그래도 넘치면(긴 이름·큰 금액) 가로 스크롤. 종이는 스크롤이 없어 전부 펼침
    <div className="overflow-x-auto overscroll-x-contain print:overflow-visible">
      <table className="w-full text-caption">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th scope="col" className="pr-4 pb-2 font-medium">{t.reports.date}</th>
            <th scope="col" className="pr-4 pb-2 font-medium">{t.reports.item}</th>
            <th scope="col" className="hidden pr-4 pb-2 text-right font-medium sm:table-cell">{t.reports.odometer}</th>
            <th scope="col" className="pb-2 text-right font-medium">{t.reports.cost}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {services.map((service) => (
            <tr key={service.id} className="tabular-nums">
              <td className="py-2.5 pr-4 whitespace-nowrap text-muted-foreground">{f.date(service.date)}</td>
              <td className="py-2.5 pr-4 text-strong">
                {serviceTypeName(t, service.type, service.customTypeName)}
                {service.odometer !== null && (
                  <span className="block text-muted-foreground sm:hidden">{f.distance(service.odometer)}</span>
                )}
              </td>
              <td className="hidden py-2.5 pr-4 text-right whitespace-nowrap text-muted-foreground sm:table-cell">
                {service.odometer === null ? UNKNOWN : f.distance(service.odometer)}
              </td>
              <td className="py-2.5 text-right whitespace-nowrap text-strong">
                {service.cost === null ? UNKNOWN : f.money(service.cost, service.currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
