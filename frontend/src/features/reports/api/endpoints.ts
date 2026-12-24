import type { AnnualReport } from '@/features/reports/api/types'
import { api } from '@/shared/api/client'

/** 차 한 대의 한 해. 주인과 공유받은 사람만(그 밖은 404) */
export function fetchAnnualReport(vehicleId: string, year: number) {
  return api.get<AnnualReport>(`/api/vehicles/${vehicleId}/reports/annual?year=${year}`)
}
