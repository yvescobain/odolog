import type { HomeData } from '@/features/summary/api/types'
import type { I18nValue } from '@/shared/i18n/I18nContext'

/** 합계의 주유 단어. 홈과 연간 리포트 공용. 전기차만이면 충전, 충전하는 차가 섞이면 주유·충전(서버가 주유비에 충전비를 합침) */
export function energyWord(vehicles: Pick<HomeData['vehicles'][number], 'powertrain'>[], { t }: I18nValue) {
  const kinds = new Set(vehicles.map((line) => line.powertrain))
  if (kinds.size === 1 && kinds.has('ELECTRIC')) return t.home.energyWord.ELECTRIC
  if (kinds.has('ELECTRIC') || kinds.has('PLUG_IN_HYBRID')) return t.home.energyWord.PLUG_IN_HYBRID
  return t.home.energyWord.COMBUSTION
}
