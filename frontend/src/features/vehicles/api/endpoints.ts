import { api } from '@/shared/api/client'
import type { PageResponse } from '@/shared/api/types'
import type {
  UpdateOdometerRequest,
  VehicleRegisterRequest,
  VehicleResponse,
  VehicleUpdateRequest,
} from '@/features/vehicles/api/types'

/** 차량 엔드포인트 */

export function fetchVehicles(page: number, size = 10) {
  return api.get<PageResponse<VehicleResponse>>(`/api/vehicles?page=${page}&size=${size}`)
}

export function fetchVehicle(vehicleId: string) {
  return api.get<VehicleResponse>(`/api/vehicles/${vehicleId}`)
}

export function registerVehicle(request: VehicleRegisterRequest) {
  return api.post<VehicleResponse>('/api/vehicles', request)
}

export function updateVehicle(vehicleId: string, request: VehicleUpdateRequest) {
  return api.patch<VehicleResponse>(`/api/vehicles/${vehicleId}`, request)
}

export function updateOdometer(vehicleId: string, request: UpdateOdometerRequest) {
  return api.patch<VehicleResponse>(`/api/vehicles/${vehicleId}/odometer`, request)
}

export function deleteVehicle(vehicleId: string) {
  return api.del(`/api/vehicles/${vehicleId}`)
}

/** 내 차 사진 올리기·바꾸기. 답은 고친 차량 */
export function uploadVehiclePhoto(vehicleId: string, jpeg: Blob) {
  return api.upload<VehicleResponse>(`/api/vehicles/${vehicleId}/vehicle-photo`, jpeg)
}

export function deleteVehiclePhoto(vehicleId: string) {
  return api.del<VehicleResponse>(`/api/vehicles/${vehicleId}/vehicle-photo`)
}

/** 사진 내용(JPEG). 세션 쿠키가 필요해 img src 대신 받아서 */
export function fetchVehiclePhoto(vehicleId: string, photoId: string) {
  return api.getBlob(`/api/vehicles/${vehicleId}/vehicle-photo/${photoId}`)
}
