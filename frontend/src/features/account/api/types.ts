/** 백엔드 account·user DTO 대응(/v3/api-docs). 백엔드 변경 시 함께 수정 */

import type { Preferences } from '@/shared/lib/preferences'

/** 보낸 필드만 변경 */
export interface UpdateProfileRequest extends Preferences {
  nickname?: string
  /** 주 1회 정비 알림 메일 */
  reminderEmail?: boolean
  companionShape?: string
  companionColor?: string
}

/** 둘 다 필수 */
export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface EmailChangeRequest {
  newEmail: string
  currentPassword: string
}

/** 계정 기록 전체. 백업용이라 계산값(연비·단가) 없음 */
export interface AccountExport {
  exportedAt: string
  user: {
    email: string
    nickname: string
    createdAt: string | null
  }
  vehicles: {
    plateNumber: string
    manufacturer: string
    modelName: string
    modelYear: number | null
    odometer: number
    createdAt: string | null
    maintenanceRecords: unknown[]
    fuelRecords: unknown[]
    expenses: unknown[]
    serviceIntervals: unknown[]
  }[]
  /** 사용자가 만든 정비 종류. 기록은 이름으로 가리킴. 이 칸이 생기기 전 파일에는 없음 */
  customServiceTypes?: unknown[]
}

/** 복원 결과. 건너뛴 수까지 공개 */
export interface AccountRestoreResult {
  addedVehicles: number
  addedMaintenanceRecords: number
  addedFuelRecords: number
  /** 같은 번호판이 있어 그 차에 기록·주기를 실제로 붙인 차량 수 */
  mergedVehicles: number
  /** 이미 같은 기록이 있어 건너뛴 수 */
  skippedRecords: number
  /** 되살린 차량별 주기 수 */
  addedServiceIntervals: number
  addedExpenses: number
  addedRenewals: number
  /** 새로 만든 정비 종류. 같은 이름이 있으면 그것을 씀 */
  addedServiceTypes: number
}
