import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import { Road } from '@/features/maintenance/components/DistanceRoad'
import type { VehicleLine } from '@/features/summary/api/types'
import { useI18n } from '@/shared/i18n/I18nContext'

/** 길을 그릴 차 수. 더 많으면 홈이 길 목록이 됨 */
const SHOWN = 3

/** 홈의 주행선. 차마다 한 줄, 급한 차부터. 정비를 적은 차만(빈 안내는 다가오는 정비가 맡음) */
export function GarageRoads({ vehicles }: { vehicles: VehicleLine[] }) {
  const { t, f } = useI18n()
  const urgency = (line: VehicleLine) => (line.overdueServiceCount > 0 ? 2 : line.dueSoonServiceCount > 0 ? 1 : 0)
  // 같은 급함이면 받은 순서 그대로
  const roads = vehicles
    .filter((line) => (line.nextServices ?? []).length > 0)
    .toSorted((a, b) => urgency(b) - urgency(a))
  if (roads.length === 0) return null

  return (
    <div className="flex flex-col gap-10">
      {roads.slice(0, SHOWN).map((line) => (
        <Road
          key={line.id}
          items={line.nextServices ?? []}
          odometer={line.odometer}
          heading={(range) => (
            <Link
              to={`/vehicles/${line.id}`}
              className="flex flex-wrap items-baseline gap-x-2.5 transition-opacity duration-200 ease-apple hover:opacity-70"
            >
              <span className="flex min-w-0 items-center gap-1">
                <span className="min-w-0 break-words">
                  {line.manufacturer} {line.modelName}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </span>
              <span className="text-caption font-normal tracking-normal text-muted-foreground">
                {/* 같은 차종 두 대를 가르는 것은 번호판뿐 */}
                <span className="whitespace-nowrap">{line.plateNumber}</span>
                {' · '}
                <span className="whitespace-nowrap">{t.maintenance.road.title(range)}</span>
              </span>
            </Link>
          )}
          note={(rest) => (rest > 0 ? t.home.roads.rest(f.count(rest)) : null)}
        />
      ))}
      {roads.length > SHOWN && (
        <p className="text-caption text-muted-foreground">{t.home.roads.more(f.count(roads.length - SHOWN))}</p>
      )}
    </div>
  )
}
