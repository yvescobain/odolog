import { queryOptions } from '@tanstack/react-query'

import { fetchAnnualReport } from '@/features/reports/api/endpoints'
import { queryKeys } from '@/shared/api/queryKeys'

/**
 * 차량 상세의 카드와 리포트 화면이 같은 조회를 씀
 * gcTime 0: 여러 기록을 합친 값이라 남겨 두면 다시 열 때 옛 숫자가 먼저 보임(홈과 같음)
 */
export function annualReportQuery(vehicleId: string, year: number) {
  return queryOptions({
    queryKey: queryKeys.annualReport(vehicleId, year),
    queryFn: () => fetchAnnualReport(vehicleId, year),
    gcTime: 0,
  })
}
