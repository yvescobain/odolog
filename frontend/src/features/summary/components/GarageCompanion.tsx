import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'

import type { HomeData } from '@/features/summary/api/types'
import { describeRemaining } from '@/features/maintenance/components/remainingText'
import { serviceTypeName } from '@/features/maintenance/components/serviceTypeName'
import { queryKeys } from '@/shared/api/queryKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import { useMediaQuery } from '@/shared/lib/hooks/useMediaQuery'
import { newMaintenanceState } from '@/shared/lib/newMaintenance'
import { Button } from '@/shared/ui/base/button'
import { Companion } from '@/shared/ui/companion'
import { useCompanionLook } from '@/shared/ui/companion-look'

/** 기뻐하는 시간. 몇 번 뛰고 원래 상태로 */
const HAPPY_MS = 4_000

/** 홈의 주인공. 가장 급한 정비 하나를 꺼내 말하고, 그 종류로 기록 폼을 여는 버튼을 냄 */
export function GarageCompanion({ data }: { data: HomeData }) {
  const i18n = useI18n()
  const { t, f } = i18n
  const look = useCompanionLook()
  const wide = useMediaQuery('(min-width: 640px)')
  const queryClient = useQueryClient()
  // 지난번 홈보다 기록이 늘었으면 방금 적고 온 것. 계정이 바뀌면 캐시째 비워져 섞이지 않음
  const [happy, setHappy] = useState(() => {
    const seen = queryClient.getQueryData<number>(queryKeys.seenRecordCount())
    return seen !== undefined && data.recordCount > seen
  })

  useEffect(() => {
    queryClient.setQueryData(queryKeys.seenRecordCount(), data.recordCount)
  }, [queryClient, data.recordCount])

  useEffect(() => {
    if (!happy) return
    const timer = setTimeout(() => setHappy(false), HAPPY_MS)
    return () => clearTimeout(timer)
  }, [happy])

  const overdue = data.vehicles.reduce((sum, line) => sum + line.overdueServiceCount, 0)
  const dueSoon = data.vehicles.reduce((sum, line) => sum + line.dueSoonServiceCount, 0)
  const recorded = data.vehicles.some((line) => line.maintenanceCount > 0)
  const words = t.home.companion
  // 숨기면 줄째. 같은 내용을 아래 길과 카드가 말함
  if (look.shape === 'NONE') return null

  // 쉬는 것은 볼 것이 있는데 급하지 않을 때만. 정비를 적은 적이 없으면 모르는 것이라 깨어 있음
  const calm = recorded && overdue === 0 && dueSoon === 0
  // 급한 순이라 첫 줄이 가장 급한 것. 여유 있는 것이면 꺼내지 않음
  const first = data.upcoming.find((item) => item.overdue || item.dueSoon)
  const name = first === undefined ? '' : serviceTypeName(t, first.type, first.customTypeName)
  const others = overdue + dueSoon - 1
  const status = !recorded
    ? words.start
    : first === undefined
      ? words.calm
      : first.overdue
        ? words.overdue(name)
        : words.dueSoon(name)

  return (
    <div className="flex flex-col items-center gap-6 text-center sm:gap-8">
      <Companion mood={happy ? 'happy' : calm ? 'asleep' : 'awake'} size={wide ? 224 : 176} />
      <div className="flex max-w-full flex-col items-center gap-3">
        <p className="max-w-[22ch] text-headline text-balance text-strong [overflow-wrap:anywhere]">
          {happy && <span className="mb-2 block text-lede text-muted-foreground">{words.saved}</span>}
          {status}
        </p>
        {recorded && first !== undefined && (
          <p className="text-body text-muted-foreground">
            {/* 한 대면 어느 차인지 말할 것이 없음 */}
            {[
              data.vehicles.length > 1 ? first.vehicleName : null,
              describeRemaining(first, i18n),
              others > 0 ? words.others(f.count(others)) : null,
            ]
              .filter((part) => part !== null)
              .join(' · ')}
          </p>
        )}
        {recorded && first !== undefined && (
          <Button
            className="mt-3 max-w-full"
            render={
              <Link
                to={`/vehicles/${first.vehicleId}`}
                state={newMaintenanceState({ type: first.type, customTypeName: first.customTypeName })}
              />
            }
          >
            <span className="min-w-0 truncate">{words.record(name)}</span>
          </Button>
        )}
        {/* 적은 정비가 없으면 첫 기록부터. 여러 대면 어느 차인지 몰라 아래 카드에서 고름 */}
        {!recorded && data.vehicles.length === 1 && (
          <Button className="mt-3" render={<Link to={`/vehicles/${data.vehicles[0].id}`} state={newMaintenanceState(null)} />}>
            {t.vehicles.detail.recordService}
          </Button>
        )}
      </div>
    </div>
  )
}
