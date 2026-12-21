import type { I18nValue } from '@/shared/i18n/I18nContext'

/** 날 수를 읽기 쉬운 단위로. 2주 미만은 일, 두 달 미만은 주, 2년 미만은 개월. 홈 정비·일정이 같은 규칙 */
export function readableDuration(days: number, { t, f }: I18nValue) {
  if (days < 14) return t.home.upcoming.days(f.count(days))
  if (days < 60) return t.home.upcoming.weeks(f.count(Math.round(days / 7)))
  const months = Math.round(days / 30.44)
  if (months < 24) return t.home.upcoming.months(f.count(months))
  // 반올림이 24개월에 닿는 716~729일도 2년. 개월 단위가 24개월로 끝나지 않게
  return t.home.upcoming.years(f.count(Math.max(2, Math.floor(days / 365))))
}
