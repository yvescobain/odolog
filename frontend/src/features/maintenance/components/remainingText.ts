import type { I18nValue } from '@/shared/i18n/I18nContext'
import { readableDuration } from '@/shared/i18n/duration'

/** 남은 양을 말하는 데 필요한 것. 홈의 다가오는 정비와 차량 상세의 다음 정비가 같은 값 */
export interface Remaining {
  overdue: boolean
  remainingKm?: number | null
  remainingDays?: number | null
}

/** 남은(지난) 양. 지났으면 지난 기준만, 아니면 둘 다 "또는" 으로. 말할 값이 없으면 null */
export function describeRemaining(item: Remaining, i18n: I18nValue): string | null {
  const { t, f } = i18n
  const km = item.remainingKm ?? null
  const days = item.remainingDays ?? null

  if (item.overdue) {
    const parts: string[] = []
    if (km !== null && km < 0) parts.push(f.distance(-km))
    if (days !== null && days < 0) parts.push(readableDuration(-days, i18n))
    // 딱 그 값·그 날이면 지남이지만 지난 양이 0
    return parts.length === 0 ? t.home.upcoming.dueToday : t.home.upcoming.over(parts.join(' · '))
  }

  // 예상 날은 거리 대신이 아니라 거리 옆의 보조. "남음" 은 판정 기준만
  const parts: string[] = []
  if (km !== null) parts.push(f.distance(km))
  if (days !== null) parts.push(readableDuration(days, i18n))
  return parts.length === 0 ? null : t.home.upcoming.left(parts.join(t.maintenance.next.or))
}
