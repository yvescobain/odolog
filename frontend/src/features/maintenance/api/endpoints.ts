import { api } from '@/shared/api/client'
import type { PageResponse } from '@/shared/api/types'
import type {
  CustomServiceType,
  CustomServiceTypeRequest,
  ServiceType,
  TypeChoice,
  MaintenanceRecordRegisterRequest,
  MaintenanceRecordResponse,
  MaintenanceRecordUpdateRequest,
  NextServiceResponse,
  ServiceIntervalRequest,
} from '@/features/maintenance/api/types'

/** 모든 경로가 /api/vehicles/{vehicleId} 아래 */
function basePath(vehicleId: string) {
  return `/api/vehicles/${vehicleId}/maintenance-records`
}

/** 종류가 없으면 전체. 만든 종류는 공개 id 로 거름 */
export function fetchRecords(
  vehicleId: string,
  page: number,
  type: TypeChoice | null = null,
  size = 10,
) {
  const filter =
    type === null ? '' : type.startsWith('custom:') ? `&customTypeId=${type.slice('custom:'.length)}` : `&type=${type}`
  const query = `page=${page}&size=${size}${filter}`

  return api.get<PageResponse<MaintenanceRecordResponse>>(`${basePath(vehicleId)}?${query}`)
}

export function registerRecord(vehicleId: string, request: MaintenanceRecordRegisterRequest, saveKey?: string) {
  return api.post<MaintenanceRecordResponse>(basePath(vehicleId), request, saveKey)
}

export function updateRecord(
  vehicleId: string,
  recordId: string,
  request: MaintenanceRecordUpdateRequest,
) {
  return api.patch<MaintenanceRecordResponse>(`${basePath(vehicleId)}/${recordId}`, request)
}

export function deleteRecord(vehicleId: string, recordId: string) {
  return api.del(`${basePath(vehicleId)}/${recordId}`)
}

/** 이력 있는 종류 전체를 한 번에 */
export function fetchNextServices(vehicleId: string) {
  return api.get<NextServiceResponse[]>(`${basePath(vehicleId)}/next-services`)
}


/**
 * 차량별 권장 주기 설정. 둘 다 null 이면 기본값 복귀
 * 204 후 fetchNextServices 재호출
 */
export function changeServiceInterval(
  vehicleId: string,
  type: ServiceType,
  request: ServiceIntervalRequest,
) {
  return api.patch(`${basePath(vehicleId)}/intervals/${type}`, request)
}

/** 이 차의 폼이 고를 만든 종류. 공유받은 차면 주인의 종류 */
export function fetchVehicleServiceTypes(vehicleId: string) {
  return api.get<CustomServiceType[]>(`${basePath(vehicleId)}/service-types`)
}

/** 만든 정비 종류. 사용자 단위라 차량 경로 밖 */
export function fetchCustomServiceTypes() {
  return api.get<CustomServiceType[]>('/api/service-types')
}

export function createCustomServiceType(request: CustomServiceTypeRequest) {
  return api.post<CustomServiceType>('/api/service-types', request)
}

export function updateCustomServiceType(typeId: string, request: CustomServiceTypeRequest) {
  return api.patch<CustomServiceType>(`/api/service-types/${typeId}`, request)
}

/** 이 종류로 적은 기록은 지워지지 않고 기타로 남음(이름은 메모로) */
export function deleteCustomServiceType(typeId: string) {
  return api.del(`/api/service-types/${typeId}`)
}
