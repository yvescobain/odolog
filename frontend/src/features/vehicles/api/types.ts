/** 백엔드 vehicle DTO 대응. 백엔드 변경 시 함께 수정 */

import type { FuelType } from '@/features/fuel/api/types'

/** 동력. 받는 기록(주유·충전)을 정함. 일반 하이브리드는 연료 */
export const POWERTRAINS = ['COMBUSTION', 'ELECTRIC', 'PLUG_IN_HYBRID'] as const
export type Powertrain = (typeof POWERTRAINS)[number]

/** 차 종류(서버 BodyType). 차 그림의 모양. 순서가 고르는 칸의 순서 */
export const BODY_TYPES = ['COMPACT', 'HATCHBACK', 'SEDAN', 'COUPE', 'SUV', 'VAN', 'PICKUP', 'TRUCK'] as const
export type BodyType = (typeof BODY_TYPES)[number]

export interface VehicleRegisterRequest {
  plateNumber: string
  manufacturer: string
  modelName: string
  modelYear: number
  /** 지금 계기판 값(km). 타던 차는 0 이 아니라 여기서 시작 */
  odometer: number
  /** 차체 색(VehicleColor 이름). 고르지 않으면 null */
  color: string | null
  /** 색상판에서 직접 고른 색(#RRGGBB). color 와 둘 중 하나만 */
  customColor?: string | null
  /** 안 보내면 연료 */
  powertrain?: Powertrain
  /** 모르면 null. 전기차에는 없음 */
  fuelType?: FuelType | null
  /** 직접 고른 차 종류. null 이면 화면이 모델명으로 짐작 */
  bodyType?: BodyType | null
}

/** 부분 수정. 주행거리는 전용 엔드포인트 */
export interface VehicleUpdateRequest {
  plateNumber?: string
  manufacturer?: string
  modelName?: string
  modelYear?: number
  color?: string
  /** 직접 고른 색(#RRGGBB). 보내면 서버가 color 를 비움. 반대도 같음 */
  customColor?: string
  /** 색 지우기(둘 다). JSON 은 키 없음과 null 이 같아 따로(서버 규칙 8) */
  clearColor?: boolean
  /** 바꿔도 이미 적은 기록은 그대로. 전기로 바꾸면 서버가 유종도 비움 */
  powertrain?: Powertrain
  fuelType?: FuelType
  clearFuelType?: boolean
  bodyType?: BodyType
  clearBodyType?: boolean
}

export interface UpdateOdometerRequest {
  odometer: number
  /** 감소 허용 여부. 자릿수 오타 정정 때만. 계기판 교체에는 맞지 않음(서버 UpdateOdometerRequest) */
  force?: boolean
}

export interface VehicleResponse {
  /** 공개 id(12자) */
  id: string
  plateNumber: string
  manufacturer: string
  modelName: string
  /** 예전 데이터는 null 가능 */
  modelYear: number | null
  odometer: number
  /** 차체 색 이름. 고르지 않았거나 이 화면이 모르는 값이면 견본 없음 */
  color: string | null
  /** 직접 고른 색(#RRGGBB). 있으면 color 는 null. 두 칸은 paintOf 로 읽음 */
  customColor: string | null
  powertrain: Powertrain
  /** 새 주유 기록의 기본 유종. 모르거나 전기차면 null */
  fuelType: FuelType | null
  /** 직접 고른 차 종류. 안 골랐거나 이 화면이 모르는 값이면 모델명으로 짐작(bodyType.ts) */
  bodyType: string | null
  /** 내 차 사진의 공개 id. 없으면 null(3D 그림) */
  photoId: string | null
  /** 권장 주기가 지난 정비 종류 수. 목록 조회에서만 채움, 그 밖에는 null */
  overdueServiceCount: number | null
  /** 곧 해야 할 정비 종류 수(지난 것 제외). 목록에서만 */
  dueSoonServiceCount: number | null
  /** OWNER · MEMBER(공유받음). 공유받은 차는 차량 정보·주기·삭제·공유를 못 함 */
  role: VehicleRole
  /** 공유받은 차의 주인 닉네임. 내 차면 null */
  ownerNickname: string | null
  /** 새 기록 금액의 통화. 기록은 주인의 통화를 따름 */
  currency: string
}

export type VehicleRole = 'OWNER' | 'MEMBER'
