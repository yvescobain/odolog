import { isCustomColor } from '@/shared/lib/paint'
import type { Paint } from '@/shared/lib/paint'
import type { Messages } from '@/shared/i18n/messages/ko'

/** 색 이름. 직접 고른 색은 이름이 없어 모두 같은 말 */
export function paintName(t: Messages, paint: Paint | null): string {
  if (paint === null) return t.vehicles.form.colorNone
  return isCustomColor(paint) ? t.vehicles.form.colorCustom : t.vehicles.form.colors[paint]
}
