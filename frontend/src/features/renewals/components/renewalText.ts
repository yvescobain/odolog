import type { I18nValue } from '@/shared/i18n/I18nContext'
import type { RenewalKind } from '@/features/renewals/api/types'
import { readableDuration } from '@/shared/i18n/duration'

/** 기타는 붙인 이름, 나머지는 종류(이름이 있으면 뒤에) */
export function renewalName(renewal: { kind: RenewalKind; name: string | null }, { t }: I18nValue) {
  if (renewal.kind === 'OTHER' && renewal.name !== null) return renewal.name
  return renewal.name === null ? t.renewalKinds[renewal.kind] : `${t.renewalKinds[renewal.kind]} · ${renewal.name}`
}

/** 남은(지난) 날. 마감일 당일은 오늘 마감, 단위는 홈 다가오는 정비와 같게(정확한 날은 행의 마감일) */
export function describeRemaining(days: number, i18n: I18nValue) {
  if (days === 0) return i18n.t.renewals.dueToday
  return days > 0
    ? i18n.t.home.upcoming.left(readableDuration(days, i18n))
    : i18n.t.home.upcoming.over(readableDuration(-days, i18n))
}
