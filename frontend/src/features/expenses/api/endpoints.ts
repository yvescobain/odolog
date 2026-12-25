import { api } from '@/shared/api/client'
import type { PageResponse } from '@/shared/api/types'
import type {
  ExpenseRegisterRequest,
  ExpenseResponse,
  ExpenseUpdateRequest,
} from '@/features/expenses/api/types'

/** 모든 경로가 /api/vehicles/{vehicleId} 아래 */
function base(vehicleId: string) {
  return `/api/vehicles/${vehicleId}/expenses`
}

/** 정렬은 서버 기본값(날짜 내림차순) */
export function fetchExpenses(vehicleId: string, page: number, size = 10) {
  return api.get<PageResponse<ExpenseResponse>>(`${base(vehicleId)}?page=${page}&size=${size}`)
}

export function registerExpense(vehicleId: string, request: ExpenseRegisterRequest, saveKey?: string) {
  return api.post<ExpenseResponse>(base(vehicleId), request, saveKey)
}

export function updateExpense(vehicleId: string, expenseId: string, request: ExpenseUpdateRequest) {
  return api.patch<ExpenseResponse>(`${base(vehicleId)}/${expenseId}`, request)
}

export function deleteExpense(vehicleId: string, expenseId: string) {
  return api.del(`${base(vehicleId)}/${expenseId}`)
}
