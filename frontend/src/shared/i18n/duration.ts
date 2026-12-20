import type { I18nValue } from '@/shared/i18n/I18nContext'

/** 날 수를 읽기 쉬운 단위로. 2주 미만은 일, 두 달 미만은 주, 2년 미만은 개월. 홈 정비·일정이 같은 규칙 */
export function readableDuration(days: number, { t, f }: I18nValue) {
  if (days < 14) return t.home.upcoming.days(f.count(days))
  if (days < 60) return t.home.upcoming.weeks(f.count(Math.round(days / 7)))
  if (days < 730) return t.home.upcoming.months(f.count(Math.round(days / 30.44)))
  return t.home.upcoming.years(f.count(Math.floor(days / 365)))
}
