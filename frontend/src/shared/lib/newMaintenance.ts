/** 다른 화면에서 고른 정비. 차량 상세가 이 종류로 새 기록 폼을 엶 */
export interface MaintenancePreset {
  /** 서버 ServiceType */
  type: string
  /** 만든 종류의 이름. 있으면 type 은 OTHER */
  customTypeName: string | null
}

/**
 * Link 의 state 로 넘김. 주소에 실으면 사용자가 지은 이름이 접속 기록과 방문 기록에 남음
 * 읽는 쪽은 readNewMaintenance
 */
export function newMaintenanceState(preset: MaintenancePreset | null) {
  return { newMaintenance: preset ?? { type: '', customTypeName: null } }
}

export function readNewMaintenance(state: unknown): MaintenancePreset | null {
  const preset = (state as { newMaintenance?: Partial<MaintenancePreset> } | null)?.newMaintenance
  if (typeof preset?.type !== 'string') return null
  return { type: preset.type, customTypeName: preset.customTypeName ?? null }
}
