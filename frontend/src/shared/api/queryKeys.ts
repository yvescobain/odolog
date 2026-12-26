import type { QueryClient } from '@tanstack/react-query'

/**
 * 조회 캐시 키 한 벌. 차량 하나의 모든 것이 ['vehicles', id] 아래
 * 기능 사이 import 없이 무효화하려고 shared 에 둠
 */
export const queryKeys = {
  /** 그 외부 로그인을 쓸 수 있는지. 사용자와 무관 */
  socialStatus: (provider: string) => ['social-status', provider] as const,
  /** 내 계정의 외부 로그인 연결 */
  socialLink: (provider: string) => ['social-link', provider] as const,
  /** 모든 차량의 캐시. 화면 밖에서 기록·설정이 바뀌었을 때 통째로 버림 */
  allVehicles: () => ['vehicles'] as const,
  vehicle: (vehicleId: string) => ['vehicles', vehicleId] as const,
  vehicleDetail: (vehicleId: string) => ['vehicles', vehicleId, 'detail'] as const,
  maintenance: (vehicleId: string) => ['vehicles', vehicleId, 'maintenance'] as const,
  maintenanceList: (vehicleId: string, page: number, filter: string | null) =>
    ['vehicles', vehicleId, 'maintenance', 'list', page, filter] as const,
  nextServices: (vehicleId: string) => ['vehicles', vehicleId, 'maintenance', 'next-services'] as const,
  fuel: (vehicleId: string) => ['vehicles', vehicleId, 'fuel'] as const,
  fuelList: (vehicleId: string, page: number) => ['vehicles', vehicleId, 'fuel', 'list', page] as const,
  fuelSummary: (vehicleId: string) => ['vehicles', vehicleId, 'fuel', 'summary'] as const,
  expenses: (vehicleId: string) => ['vehicles', vehicleId, 'expenses'] as const,
  expenseList: (vehicleId: string, page: number) => ['vehicles', vehicleId, 'expenses', 'list', page] as const,
  /** 연간 리포트. 모든 해를 한꺼번에 무효화하려고 해는 맨 뒤에 */
  reports: (vehicleId: string) => ['vehicles', vehicleId, 'report'] as const,
  annualReport: (vehicleId: string, year: number) => ['vehicles', vehicleId, 'report', year] as const,
  renewals: (vehicleId: string) => ['vehicles', vehicleId, 'renewals'] as const,
  /** 한 차량의 사진 목록(공개 id 와 기록 id). 내용은 장마다 따로 */
  photos: (vehicleId: string) => ['vehicles', vehicleId, 'photos'] as const,
  /** 내 차 사진의 내용. 바꾸면 photoId 가 달라짐 */
  vehiclePhoto: (vehicleId: string, photoId: string) => ['vehicles', vehicleId, 'vehicle-photo', photoId] as const,
  photo: (vehicleId: string, photoId: string) => ['vehicles', vehicleId, 'photos', photoId] as const,
  gettingStarted: (vehicleId: string) => ['vehicles', vehicleId, 'getting-started'] as const,
  /** 만든 정비 종류. 사용자 단위라 차량 밖. 바뀌면 모든 차량의 캐시도 버림(이름·주기가 기록과 다음 정비에 실림) */
  serviceTypes: () => ['service-types'] as const,
  /** 한 차의 폼이 고르는 종류(공유받은 차면 주인의 것). serviceTypes 아래라 종류를 바꾸면 함께 무효화 */
  vehicleServiceTypes: (vehicleId: string) => ['service-types', 'vehicle', vehicleId] as const,
  /** 주인이 보는 공유 상태 */
  shares: (vehicleId: string) => ['vehicles', vehicleId, 'shares'] as const,
  /**
   * 여러 차량을 합친 화면(홈·차량 목록). 어느 차의 기록이 바뀌어도 달라져서 화면을 떠나면 바로 버림(gcTime 0)
   * 남겨 두면 다시 열 때 옛 숫자가 먼저 보임
   */
  summary: () => ['overview', 'summary'] as const,
  /** 지난번 홈에서 본 기록 수. 서버 조회가 아니라 방금 적고 왔는지를 아는 표시 */
  seenRecordCount: () => ['seen-record-count'] as const,
  vehicleList: (page: number) => ['overview', 'vehicles', page] as const,
}

/**
 * 정비 기록 변경 뒤 다시 읽을 것. 서버가 차량 주행거리를 올렸을 수 있어 차량까지
 * 완료까지 기다림. 저장 버튼의 잠금이 새 값과 함께 풀리게
 */
export function invalidateAfterMaintenance(queryClient: QueryClient, vehicleId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.maintenance(vehicleId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.photos(vehicleId), exact: true }),
    queryClient.invalidateQueries({ queryKey: queryKeys.reports(vehicleId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.vehicleDetail(vehicleId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.gettingStarted(vehicleId) }),
  ])
}

/** 주유 기록 변경 뒤 다시 읽을 것. 주행거리가 오르면 지남 판정도 바뀌어 다음 정비까지 */
export function invalidateAfterFuel(queryClient: QueryClient, vehicleId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.fuel(vehicleId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.photos(vehicleId), exact: true }),
    queryClient.invalidateQueries({ queryKey: queryKeys.reports(vehicleId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.vehicleDetail(vehicleId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.nextServices(vehicleId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.gettingStarted(vehicleId) }),
  ])
}

/** 지출 변경 뒤 다시 읽을 것. 주행거리와 무관해 목록만(지운 기록의 사진은 서버가 함께 지워 사진 목록도) */
export function invalidateAfterExpense(queryClient: QueryClient, vehicleId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.expenses(vehicleId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.photos(vehicleId), exact: true }),
    queryClient.invalidateQueries({ queryKey: queryKeys.reports(vehicleId) }),
  ])
}
