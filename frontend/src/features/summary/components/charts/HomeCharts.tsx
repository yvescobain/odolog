import type { CategoryCost, MonthlyCost, TypeCost } from '@/features/summary/api/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { useI18n } from '@/shared/i18n/I18nContext'
import { niceMax } from '@/shared/lib/niceMax'
import { serviceTypeName } from '@/features/maintenance/components/serviceTypeName'

// 홈 차트 둘. 라이브러리 없이 HTML·CSS
// 계열 하나라 범례 없음. 눈금선은 1px 실선(점선은 예측선으로 읽힘)
// 금액은 최소 단위, 통화는 사용자 통화(서버가 같은 통화만 합산)

/**
 * energy: 주유 열·구성의 단어(energyWord). 충전비도 fuelCost 에 들어 있음
 * title: 기본은 홈의 '지난 12개월'
 * showTotal: 합계를 바로 위에 이미 적은 화면(연간 리포트)은 끔
 */
export function MonthlyCostChart({
  monthly,
  currency,
  energy,
  title,
  showTotal = true,
}: {
  monthly: MonthlyCost[]
  currency: string
  energy: string
  title?: string
  showTotal?: boolean
}) {
  const { t, f } = useI18n()
  const total = monthly.reduce((acc, entry) => acc + entry.cost, 0)
  const hero = f.moneyParts(total, currency)
  const peak = Math.max(...monthly.map((entry) => entry.cost))
  const max = niceMax(peak)
  // 값을 직접 적는 막대는 최고값 한 칸만
  const peakIndex = peak > 0 ? monthly.findIndex((entry) => entry.cost === peak) : -1
  // 지출을 안 쓰는 사람에게 0원만 있는 기타 열을 보이지 않게
  const hasExpense = monthly.some((entry) => entry.expenseCost > 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title ?? t.home.monthly.title}</CardTitle>
        <CardDescription>{t.home.monthly.description(energy)}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-8">
        {/* 히어로 숫자. 맞출 상대가 없어 tabular-nums 미사용. 좁으면 단위가 다음 줄로 */}
        {showTotal && (
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-display text-strong">{hero.value}</span>
            <span className="text-eyebrow text-muted-foreground uppercase">{hero.unit}</span>
          </div>
        )}

        <figure className="flex flex-col gap-2">
          <div className="relative">
            {/* 눈금선. h-0 + items-center 로 정확히 0·50·100% 위치 */}
            <div className="absolute inset-0 flex flex-col justify-between">
              {[max, max / 2, 0].map((tick) => (
                <div key={tick} className="flex h-0 items-center gap-3">
                  <span className="w-9 shrink-0 text-right text-axis tabular-nums text-muted-foreground sm:w-10">
                    {/* 전부 0원이면 0 눈금만 표기 */}
                    {peak > 0 || tick === 0 ? f.compactMoney(tick, currency) : ''}
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
              ))}
            </div>

            {/* 막대를 눈금선 위로 */}
            <div className="relative z-10 ml-11 flex h-40 items-end gap-0.5 sm:ml-[3.25rem] sm:h-44 sm:gap-1">
              {monthly.map((entry, index) => (
                <MonthColumn
                  key={entry.month}
                  entry={entry}
                  index={index}
                  total={monthly.length}
                  max={max}
                  currency={currency}
                  energy={energy}
                  isPeak={index === peakIndex}
                />
              ))}
            </div>
          </div>

          {/* 가로축은 차트 칸 안쪽. 밖이면 축만 잘림 */}
          <div className="ml-11 flex gap-0.5 sm:ml-[3.25rem] sm:gap-1">
            {monthly.map((entry, index) => (
              // 좁은 화면은 한 칸 걸러 라벨. 이번 달(맨 끝)부터 세어 늘 보이게. 막대는 12개 유지
              <span
                key={entry.month}
                className={`flex min-w-0 flex-1 justify-center whitespace-nowrap text-axis tabular-nums text-muted-foreground ${
                  (monthly.length - 1 - index) % 2 === 1 ? 'invisible sm:visible' : ''
                }`}
              >
                {/* 눈금에 달 표기(7월·Jul). 따로 띄운 '월' 축 이름이 구석에 홀로 남지 않게 */}
                {f.monthTick(entry.month)}
              </span>
            ))}
          </div>
        </figure>

        {/* 말풍선과 같은 값을 표로. 키보드·스크린리더용. 종이에서는 펼칠 수 없어 뺌 */}
        <details className="group print:hidden">
          <summary className="w-fit cursor-pointer list-none text-caption text-muted-foreground transition-opacity duration-200 ease-apple hover:opacity-70">
            {t.common.showAsTable}
          </summary>
          {/* 열이 많아 좁은 화면에서 가로 스크롤 허용 */}
          {/* overscroll-x-contain: iOS 사파리 뒤로가기 제스처 방지 */}
          <div className="mt-4 overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[32rem] text-caption">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th scope="col" className="pb-2 font-medium">
                    {t.home.monthly.month}
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    {t.home.monthly.count}
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    {t.home.monthly.maintenance}
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    {energy}
                  </th>
                  {hasExpense && (
                    <th scope="col" className="pb-2 text-right font-medium">
                      {t.home.monthly.expense}
                    </th>
                  )}
                  <th scope="col" className="pb-2 text-right font-medium">
                    {t.home.monthly.total}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {monthly.map((entry) => (
                  <tr key={entry.month}>
                    <td className="py-2 tabular-nums text-foreground">{f.month(entry.month)}</td>
                    <td className="py-2 text-right tabular-nums text-muted-foreground">
                      {f.number(entry.count)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-muted-foreground">
                      {f.money(entry.maintenanceCost, currency)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-muted-foreground">
                      {f.money(entry.fuelCost, currency)}
                    </td>
                    {hasExpense && (
                      <td className="py-2 text-right tabular-nums text-muted-foreground">
                        {f.money(entry.expenseCost, currency)}
                      </td>
                    )}
                    <td className="py-2 text-right tabular-nums text-strong">
                      {f.money(entry.cost, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </CardContent>
    </Card>
  )
}

/** 구성의 지출 칸. 없으면 생략 */
function expenseOf(entry: MonthlyCost, currency: string, f: { money: (minor: number, currency: string) => string }) {
  return entry.expenseCost > 0 ? f.money(entry.expenseCost, currency) : undefined
}

function MonthColumn({
  entry,
  index,
  total,
  max,
  currency,
  energy,
  isPeak,
}: {
  entry: MonthlyCost
  index: number
  total: number
  max: number
  currency: string
  energy: string
  isPeak: boolean
}) {
  const { t, f } = useI18n()
  const percent = (entry.cost / max) * 100

  // 양끝 칸은 말풍선 방향 반전. 카드 밖 이탈 방지
  const align =
    index < 2 ? 'left-0' : index > total - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2'

  // 화면 낭독기용 이름. 말풍선과 같은 내용, 달 먼저
  const label = [
    t.home.monthly.tooltipCount(f.month(entry.month), f.count(entry.count)),
    f.money(entry.cost, currency),
    ...(entry.cost > 0
      ? [t.home.monthly.breakdown(f.money(entry.maintenanceCost, currency), energy, f.money(entry.fuelCost, currency), expenseOf(entry, currency, f))]
      : []),
  ].join(', ')

  return (
    // tabIndex: 키보드로 같은 값 접근. role·이름이 없으면 낭독기는 빈 칸을 지나감
    // 판정 영역은 막대가 아닌 칸 전체
    <div
      tabIndex={0}
      role="img"
      aria-label={label}
      className="group relative flex h-full flex-1 items-end justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {entry.cost > 0 && (
        <div
          className="min-h-[3px] w-full max-w-5 animate-grow-up rounded-t-sm bg-primary transition-opacity duration-200 ease-apple group-hover:opacity-80 group-focus-visible:opacity-80"
          // 칸마다 지연. 왼쪽에서 오른쪽으로
          style={{ height: `${percent}%`, animationDelay: `${index * 45}ms` }}
        />
      )}

      {/* 값 표기는 가장 높은 달 하나만 */}
      {isPeak && (
        <span
          className="pointer-events-none absolute text-axis font-medium tabular-nums text-muted-foreground transition-opacity duration-200 group-hover:opacity-0 group-focus-visible:opacity-0"
          style={{ bottom: `calc(${percent}% + 6px)` }}
        >
          {f.compactMoney(entry.cost, currency)}
        </span>
      )}

      {/* 값 먼저, 달 이름 나중 */}
      <div
        className={`pointer-events-none absolute bottom-full z-20 mb-2 hidden rounded-md border border-border bg-background px-2.5 py-1.5 whitespace-nowrap group-hover:block group-focus-visible:block ${align}`}
      >
        <p className="text-caption font-medium tabular-nums text-strong">
          {f.money(entry.cost, currency)}
        </p>
        <p className="text-unit tabular-nums text-muted-foreground">
          {t.home.monthly.tooltipCount(f.month(entry.month), f.count(entry.count))}
        </p>
        {/* 구성은 표에도 있음 */}
        {entry.cost > 0 && (
          <p className="text-unit tabular-nums text-muted-foreground">
            {t.home.monthly.breakdown(
              f.money(entry.maintenanceCost, currency),
              energy,
              f.money(entry.fuelCost, currency),
              expenseOf(entry, currency, f),
            )}
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * 정비 종류별 비용
 * 순서 없는 항목이라 색 구분 없음. 값·건수 직접 표기라 말풍선 없음
 */
export function TypeCostChart({
  byType,
  currency,
  energy,
  hasRecords,
}: {
  byType: TypeCost[]
  currency: string
  energy: string
  hasRecords: boolean
}) {
  const { t, f } = useI18n()
  const max = Math.max(...byType.map((entry) => entry.cost), 1)
  const nothingPriced = byType.every((entry) => entry.pricedCount === 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.home.byType.title}</CardTitle>
        {/* 유류비 제외 명시. 옆 차트(정비+주유)와의 혼동 방지 */}
        <CardDescription>{t.home.byType.description(energy)}</CardDescription>
      </CardHeader>

      <CardContent>
        {byType.length === 0 ? (
          // 기록은 있는데 비었으면 전부 다른 통화. 없다고 말하면 거짓
          <p className="py-4 text-caption text-muted-foreground">
            {hasRecords ? t.home.byType.otherCurrencyOnly(currency) : t.home.byType.empty}
          </p>
        ) : (
          <ul className="flex flex-col gap-5">
            {byType.map((entry, index) => (
              <li key={`${entry.type}-${entry.customTypeName ?? ''}`} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-body text-strong">
                    {serviceTypeName(t, entry.type, entry.customTypeName)}
                    <span className="ml-2 text-unit tabular-nums text-muted-foreground">
                      {t.common.records(f.count(entry.count))}
                      {/* 일부만 금액이 있으면 합계가 무엇을 뺐는지 */}
                      {entry.pricedCount > 0 && entry.pricedCount < entry.count &&
                        ` · ${t.home.byType.unpriced(f.count(entry.count - entry.pricedCount))}`}
                    </span>
                  </span>
                  {/* 금액을 하나도 안 적었으면 0원이 아니라 모름 */}
                  {entry.pricedCount === 0 ? (
                    <span className="shrink-0 text-caption text-muted-foreground">{t.home.byType.noCost}</span>
                  ) : (
                    <span className="shrink-0 text-caption tabular-nums text-strong">{f.money(entry.cost, currency)}</span>
                  )}
                </div>

                {/* 옅은 트랙. 끝 위치만으로 비율 파악 */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-sunken">
                  <div
                    className="h-full animate-grow-right rounded-full bg-primary"
                    style={{
                      width: `${(entry.cost / max) * 100}%`,
                      animationDelay: `${index * 70}ms`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        {/* 전부 금액 없음이면 막대가 다 비어 고장처럼 보임. 채우는 법 안내 */}
        {byType.length > 0 && nothingPriced && (
          <p className="mt-6 text-caption text-muted-foreground">{t.home.byType.noCostHint}</p>
        )}
      </CardContent>
    </Card>
  )
}

/** 지출 종류별 합계. 정비 종류별과 같은 막대, 금액이 늘 있어 미입력 안내 없음 */
export function ExpenseCategoryChart({
  byCategory,
  currency,
  energy,
}: {
  byCategory: CategoryCost[]
  currency: string
  energy: string
}) {
  const { t, f } = useI18n()
  const max = Math.max(...byCategory.map((entry) => entry.cost), 1)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.home.byExpenseCategory.title}</CardTitle>
        <CardDescription>{t.home.byExpenseCategory.description(energy)}</CardDescription>
      </CardHeader>

      <CardContent>
        <ul className="flex flex-col gap-5">
          {byCategory.map((entry, index) => (
            <li key={entry.category} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-body text-strong">
                  {t.expenseCategories[entry.category]}
                  <span className="ml-2 text-unit tabular-nums text-muted-foreground">
                    {t.common.records(f.count(entry.count))}
                  </span>
                </span>
                <span className="shrink-0 text-caption tabular-nums text-strong">{f.money(entry.cost, currency)}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-sunken">
                <div
                  className="h-full animate-grow-right rounded-full bg-primary"
                  style={{ width: `${(entry.cost / max) * 100}%`, animationDelay: `${index * 70}ms` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
