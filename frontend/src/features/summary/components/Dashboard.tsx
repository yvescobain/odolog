import { Link } from 'react-router'

import { ExpenseCategoryChart, MonthlyCostChart, TypeCostChart } from '@/features/summary/components/charts/HomeCharts'
import type { HomeData } from '@/features/summary/api/types'
import { GarageCompanion } from '@/features/summary/components/GarageCompanion'
import { GarageRoads } from '@/features/summary/components/GarageRoads'
import { UpcomingServices } from '@/features/summary/components/UpcomingServices'
import { UpcomingRenewals } from '@/features/summary/components/UpcomingRenewals'
import { energyWord } from '@/features/summary/components/energyWord'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { Page } from '@/shared/ui/layout/page'
import { useI18n } from '@/shared/i18n/I18nContext'
import { useCompanionLook } from '@/shared/ui/companion-look'
import { serviceTypeName } from '@/features/maintenance/components/serviceTypeName'

/** 홈 통계. 차량이 한 대 이상일 때의 얼굴 */
export function Dashboard({ data, nickname }: { data: HomeData; nickname: string }) {
  const i18n = useI18n()
  const { t, f } = i18n
  const energy = energyWord(data.vehicles, i18n)
  // 캐릭터의 한마디가 설명을 대신함
  const spoken = useCompanionLook().shape !== 'NONE'

  return (
    <Page
      eyebrow={t.eyebrows.overview}
      title={t.home.title(nickname)}
      description={spoken ? undefined : t.home.description(energy)}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {/* 한 대면 아래 버튼이 상세로 가서 목록의 등록 버튼에 닿을 길이 없음. 홈에서 바로 */}
          <Button size="sm" variant="ghost" render={<Link to="/vehicles/new" />}>
            {t.vehicles.list.register}
          </Button>
          {/* 한 대면 그 차로 바로 이동, 여러 대면 목록으로 */}
          <Button
            size="sm"
            variant="secondary"
            render={
              <Link to={data.vehicles.length === 1 ? `/vehicles/${data.vehicles[0].id}` : '/vehicles'} />
            }
          >
            {data.vehicles.length === 1 ? t.home.goRecord : t.home.myVehicles}
          </Button>
        </div>
      }
    >
      {/* 첫눈에 할 일. 통계보다 위 */}
      <GarageCompanion data={data} />
      <GarageRoads vehicles={data.vehicles} />
      <UpcomingServices data={data} />
      <UpcomingRenewals data={data} />

      <StatTiles data={data} />

      {/* 통화가 다른 기록은 더할 수 없어 뺌. 말없이 빼지 않음 */}
      {data.otherCurrencyRecordCount > 0 && (
        <p className="-mt-4 text-caption text-muted-foreground sm:-mt-8">
          {t.home.otherCurrency(f.count(data.otherCurrencyRecordCount), data.currency)}
        </p>
      )}

      {/* 히어로 숫자가 있는 차트라 전체 폭 */}
      <MonthlyCostChart monthly={data.monthly} currency={data.currency} energy={energy} />

      {/* 두 카드 나란히. grid-cols-1: 열 최소 0, 긴 한 줄 글자가 좁은 화면 폭을 밀지 않게 */}
      {/* items-start: 짧은 카드가 옆 카드 높이로 늘어 아래가 비지 않게 */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {/* 정비와 지출은 같은 열. 최근 활동이 옆 열 */}
        <div className="flex flex-col gap-6">
          <TypeCostChart
            byType={data.byType}
            currency={data.currency}
            energy={energy}
            hasRecords={data.vehicles.some((line) => line.maintenanceCount > 0)}
          />
          {/* 지출을 적은 적이 없으면 카드째 숨김. 정비·주유만 쓰는 사람에게 빈 카드 */}
          {data.byExpenseCategory.length > 0 && (
            <ExpenseCategoryChart byCategory={data.byExpenseCategory} currency={data.currency} energy={energy} />
          )}
        </div>
        <RecentActivities recent={data.recent} />
      </div>

      <VehicleBreakdown vehicles={data.vehicles} />
    </Page>
  )
}

function StatTiles({ data }: { data: HomeData }) {
  const i18n = useI18n()
  const { t, f } = i18n
  const cost = f.moneyParts(data.totalCost, data.currency)

  // 전부 서버 집계값
  const tiles = [
    { label: t.home.tiles.labels.vehicles, value: f.number(data.vehicleCount), unit: t.home.tiles.vehicles, note: null, phone: 'order-1' },
    // 차마다 계기판 값을 더한 수. 한 대의 주행거리로 읽히지 않게
    {
      label: t.home.tiles.labels.distance,
      value: f.distanceNumber(data.totalOdometer),
      unit: f.distanceUnit,
      note: t.home.tiles.distanceNote,
      phone: 'order-3 col-span-2',
    },
    { label: t.home.tiles.labels.records, value: f.number(data.recordCount), unit: t.home.tiles.records, note: null, phone: 'order-2' },
    {
      label: t.home.tiles.labels.cost,
      value: cost.value,
      unit: cost.unit,
      // 정비·주유·지출 구성 표시
      note: t.home.tiles.breakdown(
        f.moneyParts(data.maintenanceCost, data.currency).value,
        energyWord(data.vehicles, i18n),
        f.moneyParts(data.fuelCost, data.currency).value,
        // 지출을 안 쓰는 사람에게 '기타 0' 을 늘 보이지 않게
        data.expenseCost > 0 ? f.moneyParts(data.expenseCost, data.currency).value : undefined,
      ),
      phone: 'order-4 col-span-2',
    },
  ]

  return (
    // gap-px 격자. 1px 틈으로 선 색이 비침
    // 칸이 투명해지는 등장 연출 금지
    // 폰은 짧은 수(차량·기록)만 한 줄에 둘, 긴 수(주행거리·유지비)는 한 줄 전체. sm 부터 원래 순서
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:rounded-2xl lg:grid-cols-4">
      {tiles.map(({ label, value, unit, note, phone }) => (
        <div key={label} className={`flex min-w-0 flex-col gap-4 bg-background p-5 sm:order-none sm:col-span-1 sm:gap-5 sm:p-8 ${phone}`}>
          <dt className="text-eyebrow text-muted-foreground uppercase">{label}</dt>
          {/* 큰 숫자라 tabular-nums 미사용, 굵기 낮춤 */}
          <dd className="flex items-baseline gap-1.5 text-[clamp(2rem,1.2rem+3.2vw,2.75rem)] leading-[0.95] font-light tracking-[-0.045em] text-strong">
            {value}
            <span className="text-caption font-normal tracking-normal text-muted-foreground">
              {unit}
            </span>
          </dd>

          {/* dl 안이라 p 가 아니라 같은 항목의 두 번째 dd */}
          {note !== null && <dd className="text-caption tabular-nums text-muted-foreground">{note}</dd>}
        </div>
      ))}
    </dl>
  )
}

function VehicleBreakdown({ vehicles }: { vehicles: HomeData['vehicles'] }) {
  const { t, f } = useI18n()

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.home.vehicles.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {vehicles.map((line) => (
            <li key={line.id} className="py-5 first:pt-0 last:pb-0">
              <Link
                to={`/vehicles/${line.id}`}
                className="flex items-center justify-between gap-4 transition-opacity duration-200 ease-apple hover:opacity-70"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  {/* flex-wrap: 좁으면 배지가 다음 줄로. 배지에 밀려 이름이 0 폭이 되지 않게 */}
                  <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="min-w-0 max-w-full truncate text-body text-strong">
                      {line.manufacturer} {line.modelName}
                    </span>
                    {/* 지난 정비 표시. 빨강 대신 테두리(NextServiceCard 참고) */}
                    {line.overdueServiceCount > 0 && (
                      <span className="shrink-0 rounded-full border border-strong/30 px-2 py-0.5 text-unit font-medium text-strong">
                        {t.vehicles.overdue(f.count(line.overdueServiceCount))}
                      </span>
                    )}
                    {line.dueSoonServiceCount > 0 && (
                      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-unit text-muted-foreground">
                        {t.vehicles.dueSoon(f.count(line.dueSoonServiceCount))}
                      </span>
                    )}
                  </p>
                  {/* 덩어리마다 줄바꿈 금지. 좁으면 덩어리째 다음 줄로(16.2 와 km/L 이 갈리지 않게) */}
                  <p className="text-caption text-muted-foreground">
                    <span className="whitespace-nowrap">{line.plateNumber}</span>
                    {line.ownerNickname !== null && (
                      <>
                        {' · '}
                        <span className="whitespace-nowrap">{t.shares.sharedBy(line.ownerNickname)}</span>
                      </>
                    )}
                    {' · '}
                    <span className="whitespace-nowrap">
                      {t.home.vehicles.maintenanceCount(f.count(line.maintenanceCount))}
                    </span>
                    {/* 평균 연비·전비. 없으면 자리 자체를 비움. 전기차는 연비 자리가 늘 비어 전비만 */}
                    {line.averageEfficiency !== null && (
                      <>
                        {' · '}
                        <span className="whitespace-nowrap">{f.efficiency(line.averageEfficiency, 1)}</span>
                      </>
                    )}
                    {line.averageElectricEfficiency !== null && (
                      <>
                        {' · '}
                        <span className="whitespace-nowrap">
                          {f.electricEfficiency(line.averageElectricEfficiency, 1)}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <p className="text-body tabular-nums text-strong">
                    {f.distance(line.odometer)}
                  </p>
                  <p className="text-caption tabular-nums text-muted-foreground">
                    {line.lastServiceDate === null
                      ? t.home.vehicles.noService
                      : t.home.vehicles.lastService(f.date(line.lastServiceDate))}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function RecentActivities({ recent }: { recent: HomeData['recent'] }) {
  const { t, f } = useI18n()

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.home.recent.title}</CardTitle>
      </CardHeader>
      <CardContent>
        {recent.length === 0 ? (
          <p className="py-4 text-caption text-muted-foreground">{t.home.recent.empty}</p>
        ) : (
          <ul className="divide-y divide-border">
            {recent.map((item) => (
              // key 에 kind 포함. 테이블이 달라 id 충돌 가능
              <li key={`${item.kind}-${item.recordId}`} className="py-5 first:pt-0 last:pb-0">
                {/* 그 차량 상세로. 차량별 목록과 같은 모양 */}
                <Link
                  to={`/vehicles/${item.vehicleId}`}
                  className="flex items-start justify-between gap-4 transition-opacity duration-200 ease-apple hover:opacity-70"
                >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-body text-strong">
                    {item.type !== null
                      ? serviceTypeName(t, item.type, item.customTypeName)
                      : item.category !== null
                        ? t.expenseCategories[item.category]
                        : item.energy === 'ELECTRIC'
                          ? t.home.recent.charge
                          : t.home.recent.fuel}
                    {/* 주유는 넣은 양. 차량 이름 줄에 두면 긴 이름의 말줄임에 같이 잘림 */}
                    {item.liters !== null && (
                      <span className="text-caption tabular-nums text-muted-foreground"> · {f.volume(item.liters)}</span>
                    )}
                    {item.kwh !== null && (
                      <span className="text-caption tabular-nums text-muted-foreground"> · {f.energy(item.kwh)}</span>
                    )}
                  </p>
                  <p className="truncate text-caption text-muted-foreground">{item.vehicleName}</p>
                </div>

                <div className="shrink-0 text-right">
                  {/* 금액 없음은 기호 대신 글자로, 흐린 색. 기록마다 자기 통화 */}
                  {item.cost === null ? (
                    <p className="text-caption text-muted-foreground">{t.home.recent.noCost}</p>
                  ) : (
                    <p className="text-body tabular-nums text-strong">{f.money(item.cost, item.currency)}</p>
                  )}
                  <p className="text-caption tabular-nums text-muted-foreground">
                    {f.date(item.date)}
                  </p>
                </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
