import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import type { HomeData } from '@/features/summary/api/types'
import { queryKeys } from '@/shared/api/queryKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import { Companion } from '@/shared/ui/companion'
import { useCompanionLook } from '@/shared/ui/companion-look'

/** 기뻐하는 시간. 몇 번 뛰고 원래 상태로 */
const HAPPY_MS = 4_000

/** 홈 맨 위의 캐릭터와 한 줄. 급한 정비가 있는지를 표정과 글로 */
export function GarageCompanion({ data }: { data: HomeData }) {
  const { t, f } = useI18n()
  const look = useCompanionLook()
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
  const status = !recorded
    ? words.start
    : overdue > 0
      ? words.overdue(f.count(overdue))
      : dueSoon > 0
        ? words.dueSoon(f.count(dueSoon))
        : words.calm

  return (
    <div className="flex items-center gap-4 sm:gap-5">
      <Companion mood={happy ? 'happy' : calm ? 'asleep' : 'awake'} />
      <p className="min-w-0 text-body text-foreground">
        {happy && <span className="block font-semibold text-strong">{words.saved}</span>}
        {status}
      </p>
    </div>
  )
}
