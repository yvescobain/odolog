import type { NextServiceResponse, ServiceType } from '@/features/maintenance/api/types'
import type { MonthlyCost } from '@/features/summary/api/types'

// 백엔드 AnnualReportResponse 대응. 금액은 최소 단위, 거리는 km, 날짜는 'YYYY-MM-DD'

export interface AnnualReport {
  vehicle: { id: string; plateNumber: string; manufacturer: string; modelName: string; powertrain: string }
  year: number
  /** 고를 수 있는 해. 최근 순 */
  years: number[]
  /** 다음 정비를 판정한 날. 지난 해의 리포트도 오늘 */
  today: string
  /** 차 주인의 통화 */
  currency: string
  recordCount: number
  /** 통화가 달라 합계에서 뺀 건수 */
  otherCurrencyCount: number
  totalCost: number
  fuelCost: number
  maintenanceCost: number
  expenseCost: number
  /** 1월부터 12칸 */
  monthly: MonthlyCost[]
  /** 잴 수 없으면 null */
  distance: AnnualDistance | null
  /** 날짜 오름차순 */
  services: ServiceLine[]
  nextServices: NextServiceResponse[]
}

export interface AnnualDistance {
  km: number
  /** 전년도 날짜일 수 있음 */
  from: string
  to: string
  /** 1km 에 든 최소 단위 금액. 낼 수 없으면 null */
  costPerKm: number | null
}

export interface ServiceLine {
  id: string
  date: string
  type: ServiceType
  customTypeName: string | null
  /** 모르면 null */
  odometer: number | null
  /** 모르면 null. 0 은 무료 */
  cost: number | null
  currency: string
}
