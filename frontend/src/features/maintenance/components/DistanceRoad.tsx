import { useId } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'

import { fetchNextServices } from '@/features/maintenance/api/endpoints'
import type { ServiceType } from '@/features/maintenance/api/types'
import { layoutRoad, textWidth } from '@/features/maintenance/components/roadLayout'
import { describeRemaining } from '@/features/maintenance/components/remainingText'
import { serviceTypeName } from '@/features/maintenance/components/serviceTypeName'
import { queryKeys } from '@/shared/api/queryKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import type { I18nValue } from '@/shared/i18n/I18nContext'
import { useElementWidth } from '@/shared/lib/hooks/useElementWidth'
import { fromKm, toKm } from '@/shared/lib/units'

const LANE = 42
/** 길에서 첫 층 글자 아랫변까지 */
const POLE = 14

/** 길에 세울 정비. 차량 상세의 다음 정비와 홈 요약이 함께 가진 값 */
interface RoadItem {
  type: ServiceType
  customTypeName: string | null
  overdue: boolean
  dueSoon: boolean
  remainingKm?: number | null
  remainingDays?: number | null
}

/** 차량 상세의 주행선. 다음 정비 카드와 같은 조회를 나눠 써 요청이 늘지 않음 */
export function DistanceRoad({ vehicleId, odometer }: { vehicleId: string; odometer: number }) {
  const { t, f } = useI18n()
  const { data } = useQuery({
    queryKey: queryKeys.nextServices(vehicleId),
    queryFn: () => fetchNextServices(vehicleId),
  })

  return (
    <Road
      items={data ?? []}
      odometer={odometer}
      heading={(range) => t.maintenance.road.title(range)}
      note={(rest) => {
        if (data === undefined) return null
        if (data.length === 0) return t.maintenance.road.empty
        return rest > 0 ? t.maintenance.road.rest(f.count(rest)) : null
      }}
    />
  )
}

/**
 * 주행선. 지나온 길·지금·앞으로 만날 정비를 주행거리 자리에 세움
 * 조정·근거는 다음 정비 카드가 맡음
 */
export function Road({
  items,
  odometer,
  heading,
  note,
}: {
  items: RoadItem[]
  odometer: number
  /** 제목. 앞길의 길이를 받음 */
  heading: (range: string) => ReactNode
  /** 제목 옆 한 줄. 길에 못 세운 수를 받음 */
  note: (rest: number) => string | null
}) {
  const i18n = useI18n()
  const { t, f, unitSystem } = i18n
  const titleId = useId()
  const { ref, width } = useElementWidth<HTMLDivElement>(720)

  const services = items
    // 권장 주기가 없는 종류는 알릴 시점이 없음. 못 세운 수에도 넣지 않음
    .filter((item) => item.overdue || item.remainingKm != null || item.remainingDays != null)
    .map((item) => ({
      key: `${item.type}-${item.customTypeName ?? ''}`,
      name: serviceTypeName(t, item.type, item.customTypeName),
      remaining: item.remainingKm == null ? null : fromKm(unitSystem, item.remainingKm),
      overdue: item.overdue,
      dueSoon: item.dueSoon,
      detail: describeDistance(item, i18n),
    }))
  const title = (group: typeof services) =>
    group.length <= 2 ? group.map((service) => service.name).join(' · ') : `${group[0].name} +${group.length - 1}`

  const current = fromKm(unitSystem, odometer)
  const road = layoutRoad(services, current, width, (group) =>
    Math.max(textWidth(title(group), 13), textWidth(group[0].detail, 11)) + 12,
  )
  const lanes = Math.max(0, ...road.flags.map((flag) => flag.lane + 1))
  const height = POLE + lanes * LANE
  const noteText = note(road.rest)

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id={titleId} className="min-w-0 text-section text-strong">
          {heading(f.distance(toKm(unitSystem, road.range)))}
        </h2>
        {noteText !== null && <p className="text-caption text-muted-foreground">{noteText}</p>}
      </div>

      {/* 같은 내용을 다음 정비·다가오는 정비 카드가 글로 말함. 낭독기에는 그쪽만 */}
      <div ref={ref} aria-hidden="true" className="relative" style={{ height: height + 38 }}>
        {road.flags.map(({ services: group, x, lane, maxWidth }) => {
          const { key, detail, overdue, dueSoon } = group[0]
          return (
            // 정비를 적으면 깃발이 새 자리로 옮겨 감. 무엇이 바뀌었는지가 보이게
            <div
              key={key}
              className="absolute transition-[left,height] duration-700 ease-apple"
              style={{ left: x, bottom: 38, height: POLE + (lane + 1) * LANE - 6 }}
            >
              <span className={`absolute inset-y-0 left-0 w-px ${overdue ? 'bg-strong' : 'bg-border-strong'}`} />
              <div className="flex flex-col gap-0.5 pl-2 whitespace-nowrap" style={{ maxWidth }}>
                <span className={`truncate text-caption leading-tight ${overdue ? 'font-semibold text-strong' : 'text-foreground'}`}>
                  {title(group)}
                </span>
                <span className={`truncate text-unit leading-tight tabular-nums ${overdue ? 'text-strong' : 'text-muted-foreground'}`}>
                  {detail}
                </span>
              </div>
              {/* 지남은 채운 점, 곧은 진한 고리, 여유는 옅은 고리 */}
              <span
                className={`absolute -bottom-[5px] -left-[4.5px] z-10 size-2.5 rounded-full border-2 ${
                  overdue ? 'border-strong bg-strong' : `bg-background ${dueSoon ? 'border-strong' : 'border-faint'}`
                }`}
              />
            </div>
          )
        })}

        {/* 길. 지나온 쪽은 굵게, 앞은 가늘게. 양 끝은 이어진다는 뜻으로 흐려짐 */}
        <div className="absolute inset-x-0 bottom-0 h-[38px] [mask-image:linear-gradient(to_right,transparent,black_3%,black_92%,transparent)]">
          <span className="absolute top-0 right-0 h-px bg-border-strong" style={{ left: road.now }} />
          <span className="absolute -top-px h-[3px] bg-strong" style={{ left: road.start, width: road.now - road.start }} />
          {road.ticks.map((tick) => (
            <span
              key={tick.value}
              className={`absolute top-0 w-px bg-border-strong ${tick.major ? 'h-2.5' : 'h-1.5'}`}
              style={{ left: tick.x }}
            >
              {/* 지금 값과 겹치는 눈금 숫자는 뺌 */}
              {tick.major && Math.abs(tick.x - road.now) > 64 && tick.x < width - 24 && (
                <span className="absolute top-4 -translate-x-1/2 text-axis leading-none tabular-nums text-muted-foreground">
                  {f.number(tick.value)}
                </span>
              )}
            </span>
          ))}
        </div>

        {/* 지금. 계기판 바늘 */}
        <div className="absolute bottom-0 h-[38px]" style={{ left: road.now }}>
          <span className="absolute -top-2 left-0 h-[18px] w-0.5 -translate-x-1/2 rounded-full bg-strong" />
          <span className="absolute top-3.5 -translate-x-1/2 text-unit leading-none font-semibold whitespace-nowrap tabular-nums text-strong">
            {f.distance(odometer)}
          </span>
        </div>
      </div>
    </section>
  )
}

/** 깃발 둘째 줄. 자리가 곧 거리라 여유 있는 정비는 거리만, 지났거나 곧이면 날짜 기준까지 */
function describeDistance(item: RoadItem, i18n: I18nValue) {
  const remaining =
    item.overdue || item.dueSoon ? item : { overdue: false, remainingKm: item.remainingKm, remainingDays: null }
  return describeRemaining(remaining, i18n) ?? ''
}
