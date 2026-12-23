/** 백엔드 fuel DTO 대응. 백엔드 변경 시 함께 수정 */

/** 주유(L)·충전(kWh). 효율 구간은 에너지마다 따로 */
export const ENERGIES = ['FUEL', 'ELECTRIC'] as const
export type Energy = (typeof ENERGIES)[number]

/** 유종. 차량에는 새 기록의 기본값, 기록에는 그때 넣은 것 */
export const FUEL_TYPES = ['GASOLINE', 'PREMIUM_GASOLINE', 'DIESEL', 'LPG'] as const
export type FuelType = (typeof FUEL_TYPES)[number]

/** 차량 동력. vehicles 의 Powertrain 과 같은 값(기능끼리 import 하지 않으려고 여기 둠) */
export type VehiclePowertrain = 'COMBUSTION' | 'ELECTRIC' | 'PLUG_IN_HYBRID'

export interface FuelRecordRegisterRequest {
  fueledAt: string
  odometer: number
  /** 백엔드 BigDecimal(6,2). 모르면 null, 0 은 서버가 거부 */
  liters: number | null
  totalCost: number | null
  memo?: string
  /** 가득 채웠는지(충전은 완충). 안 보내면 가득 */
  fullTank?: boolean
  /** 안 보내면 차량 동력의 기본(전기차는 충전) */
  energy?: Energy
  /** 충전량(kWh). 충전 기록만, 주유는 liters */
  kwh?: number | null
  /** 모르면 null. 충전이면 보내지 않음 */
  fuelType?: FuelType | null
}

/**
 * 부분 수정. 보낸 필드만 변경
 * liters·totalCost 의 비움은 clear 플래그로. JSON 의 키 없음과 null 이 같게 도착
 */
export interface FuelRecordUpdateRequest {
  fueledAt?: string
  odometer?: number
  liters?: number
  totalCost?: number
  /** 주유량 비움 */
  clearLiters?: boolean
  /** 결제 금액 비움 */
  clearTotalCost?: boolean
  memo?: string
  /** 연비 기준점 표시/해제. 안 보내면 유지 */
  resetPoint?: boolean
  /** 가득 채웠는지. 안 보내면 유지 */
  fullTank?: boolean
  /** 충전량. 에너지는 바꿀 수 없음 */
  kwh?: number
  clearKwh?: boolean
  /** 유종. 충전 기록에는 없음 */
  fuelType?: FuelType
  clearFuelType?: boolean
}

/** 이 기록이 닫는 구간 / 같은 주행거리에서 앞서 닫힌 구간 / 뒤의 가득 주유 구간 / 어디에도 안 들어감 */
export type FuelLitersUse = 'CLOSING' | 'PREVIOUS' | 'NEXT' | 'NONE'

/** 가득 주유인데 연비가 없는 이유. 출발이 덜 채움 / 구간 안의 주유량을 모름 */
export type FuelEfficiencyGap = 'START_NOT_FULL' | 'LITERS_UNKNOWN'

export interface FuelRecordResponse {
  /** 공개 id(12자) */
  id: string
  energy: Energy
  /** 모르거나 충전이면 null */
  fuelType: FuelType | null
  fueledAt: string
  odometer: number
  /** 주유량(L). 안 적었으면·충전이면 null */
  liters: number | null
  /** 충전량(kWh). 안 적었으면·주유면 null */
  kwh: number | null
  /** 통화의 최소 단위. 안 적었으면 null, 합계에서만 0 */
  totalCost: number | null
  /** ISO 4217. 기록할 때의 사용자 통화 */
  currency: string
  memo: string | null
  /** 연비 기준점 여부. 이 기록의 구간 연비는 null */
  resetPoint: boolean
  /** 가득 채웠는지. 덜 채웠으면 연비는 다음 가득 주유에서 합쳐 계산 */
  fullTank: boolean
  /** 이 주유량이 들어간 구간(서버 계산). 덜 채움·같은 주행거리 행의 안내 근거 */
  litersUse: FuelLitersUse

  /** 단위당 단가(주유 L, 충전 kWh, 통화의 최소 단위). 양·금액 중 하나라도 없으면 null */
  pricePerLiter: number | null
  /**
   * 직전 주유 이후 거리(km). 이하 서버 계산값
   * 첫 기록·기준점·직전과 같은 주행거리면 null. 연비 구간이 안 닫혀도 거리는 채움
   */
  distance: number | null
  /** 효율(주유 km/L, 충전 km/kWh) */
  efficiency: number | null
  /** 가득 주유인데 연비가 없는 이유(서버 계산). 아니면 null */
  efficiencyGap: FuelEfficiencyGap | null
  /** 물리적으로 불가능한 연비(50 초과·2 미만) = 입력 오류 */
  efficiencySuspicious: boolean
  /** 주유 기록 누락 의심 구간. 평균에서도 제외 */
  missingRecordSuspected: boolean
  /** 주행거리는 더 큰데 날짜가 직전 기록보다 이름 */
  dateBeforePrevious: boolean
}

export interface FuelSummaryResponse {
  recordCount: number
  /** 사용자 통화 기록만의 합(최소 단위). 금액을 적은 기록이 없으면 null */
  totalCost: number | null
  currency: string
  /** 통화가 달라 totalCost 에서 뺀 기록 수 */
  otherCurrencyRecordCount: number
  /** 주유량을 적은 기록이 없으면 null */
  totalLiters: number | null
  /** 2건 미만이면 null */
  totalDistance: number | null
  averageEfficiency: number | null
  /** 최근 주유 기록. 연비 초기화 대상, 없으면 null */
  latestRecordId: string | null
  /** 적용 중인 기준점. 없으면 null */
  resetPointId: string | null
  /** 기록 누락으로 보여 평균에서 뺀 구간 수 */
  longSegmentCount: number
  /** 불가능한 값이라 평균에서 뺀 구간 수 */
  excludedSegmentCount: number
  /** 최근 구간 연비(오래된 것부터, 최대 12개) */
  trend: { fueledAt: string; efficiency: number }[]
  /** 충전만의 같은 계산(km/kWh). 위의 건수·비용·주행은 주유와 충전을 합친 값, 주유량·연비·기준점은 주유만 */
  electric: ElectricSummary
}

export interface ElectricSummary {
  recordCount: number
  totalKwh: number | null
  averageEfficiency: number | null
  latestRecordId: string | null
  resetPointId: string | null
  longSegmentCount: number
  excludedSegmentCount: number
  trend: { fueledAt: string; efficiency: number }[]
}
