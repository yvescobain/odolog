import type { ExpenseCategory } from '@/features/expenses/api/types'
import type { ServiceType } from '@/features/maintenance/api/types'
import type { RenewalKind } from '@/features/renewals/api/types'

// 홈 요약. 백엔드 summary DTO 대응, 계산은 서버

/** 월별 유지비 한 칸. 빈 달도 0 으로 채운 12칸 */
export interface MonthlyCost {
  /** 'YYYY-MM' */
  month: string
  /** 정비 + 주유 + 지출 */
  cost: number
  maintenanceCost: number
  fuelCost: number
  expenseCost: number
  count: number
}

/** 정비 종류별 합계. 기록 있는 종류만, 비용 내림차순 */
export interface TypeCost {
  type: ServiceType
  cost: number
  count: number
  /** 금액을 적은 건수. 0 이면 cost 의 0 은 모름 */
  pricedCount: number
  /** 만든 종류는 종류마다 한 줄. 이름, 없으면 null */
  customTypeName: string | null
}

/** 지출 종류별 합계. 기록 있는 종류만, 금액 내림차순 */
export interface CategoryCost {
  category: ExpenseCategory
  cost: number
  count: number
}

export interface VehicleLine {
  /** 차량 공개 id */
  id: string
  plateNumber: string
  manufacturer: string
  modelName: string
  /** 차체 색 이름 */
  color: string | null
  odometer: number
  maintenanceCount: number
  /** 정비 이력 없으면 null */
  lastServiceDate: string | null
  /** 기준점 뒤에 닫힌 가득 → 가득 구간이 없으면 null(주유 1건·전부 덜 채움·주유량 모름 포함) */
  averageEfficiency: number | null
  /** 권장 주기가 지난 정비 종류 수. 차량 상세와 같은 계산 */
  overdueServiceCount: number
  /** 곧 해야 할 정비 종류 수(지난 것 제외) */
  dueSoonServiceCount: number
  /** 동력(COMBUSTION·ELECTRIC·PLUG_IN_HYBRID). 모르는 값은 연료처럼 */
  powertrain: string
  /** 충전 구간 평균 전비(km/kWh). 없으면 null */
  averageElectricEfficiency: number | null
  /** 공유받은 차의 주인 닉네임. 내 차면 null */
  ownerNickname: string | null
  /** 이 차의 다음 정비 전부. 홈의 주행선. 옛 서버면 없음 */
  nextServices?: RoadServiceResponse[]
}

export interface RoadServiceResponse {
  type: ServiceType
  customTypeName: string | null
  overdue: boolean
  dueSoon: boolean
  remainingKm: number | null
  remainingDays: number | null
}

/**
 * 최근 활동 한 줄. 정비·주유·지출 공용, kind 로 구분
 * 정렬은 서버 완료
 */
export interface RecentActivity {
  kind: 'MAINTENANCE' | 'FUEL' | 'EXPENSE'
  /** 공개 id */
  recordId: string
  /** 'YYYY-MM-DD' */
  date: string
  vehicleId: string
  vehicleName: string
  /** 주유 금액 없음이면 null. 최소 단위 */
  cost: number | null
  /** 이 기록의 통화. 사용자 통화와 다를 수 있음 */
  currency: string
  type: ServiceType | null
  liters: number | null
  /** 주유 기록만. FUEL·ELECTRIC */
  energy: string | null
  /** 충전량(kWh). 충전만 */
  kwh: number | null
  /** 지출만 */
  category: ExpenseCategory | null
  /** 정비 중 만든 종류만 */
  customTypeName: string | null
}

/** 다가오는 정비 한 줄. 남은 양은 서버의 오늘·현재 주행거리 기준 */
export interface UpcomingService {
  vehicleId: string
  vehicleName: string
  type: ServiceType
  overdue: boolean
  dueSoon: boolean
  /** 지났으면 음수, 주행거리 기준이 없으면 null */
  remainingKm: number | null
  /** 지났으면 음수, 기간 기준이 없으면 null */
  remainingDays: number | null
  nextOdometer: number | null
  /** 'YYYY-MM-DD' */
  nextDate: string | null
  /** 주행거리 기준에 닿을 예상 날. 날짜 기준보다 이를 때만 */
  estimatedDate: string | null
  /** 예상 날까지 남은 날 */
  estimatedDays: number | null
  /** 만든 종류의 이름. 있으면 type 은 OTHER */
  customTypeName: string | null
}

export interface UpcomingRenewal {
  vehicleId: string
  vehicleName: string
  /** 일정의 공개 id */
  renewalId: string
  kind: RenewalKind
  name: string | null
  /** 'YYYY-MM-DD' */
  dueDate: string
  repeatMonths: number | null
  overdue: boolean
  dueSoon: boolean
  /** 지났으면 음수 */
  remainingDays: number
}

export interface HomeData {
  vehicleCount: number
  totalOdometer: number
  /** 정비 + 주유 + 지출 건수 */
  recordCount: number
  /** 아래 금액·월별·종류별의 통화(사용자 설정) */
  currency: string
  /** 통화가 달라 금액 합계에서 뺀 기록 수 */
  otherCurrencyRecordCount: number
  /** 정비비 + 유류비 + 지출. 구성도 함께. 최소 단위 */
  totalCost: number
  maintenanceCost: number
  fuelCost: number
  expenseCost: number
  monthly: MonthlyCost[]
  byType: TypeCost[]
  byExpenseCategory: CategoryCost[]
  vehicles: VehicleLine[]
  recent: RecentActivity[]
  /** 모든 차량에서 급한 순 5건 */
  upcoming: UpcomingService[]
  /** 다음 시점이 있는 정비 전체 수 */
  upcomingTotal: number
  /** 모든 차량의 일정, 마감 이른 순 5건 */
  renewals: UpcomingRenewal[]
  renewalTotal: number
}
