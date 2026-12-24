import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import {
  invalidateAfterExpense,
  invalidateAfterFuel,
  invalidateAfterMaintenance,
  queryKeys,
} from '@/shared/api/queryKeys'

/** 키마다 데이터를 넣어 두고, 무효화 뒤 어느 키가 낡음 표시됐는지 */
function seeded() {
  const client = new QueryClient()
  const keys = {
    maintenanceList: queryKeys.maintenanceList('V1', 0, null),
    nextServices: queryKeys.nextServices('V1'),
    fuelList: queryKeys.fuelList('V1', 0),
    fuelSummary: queryKeys.fuelSummary('V1'),
    expenseList: queryKeys.expenseList('V1', 0),
    renewals: queryKeys.renewals('V1'),
    report: queryKeys.annualReport('V1', 2025),
    otherReport: queryKeys.annualReport('V2', 2025),
    photos: queryKeys.photos('V1'),
    photo: queryKeys.photo('V1', 'P1'),
    detail: queryKeys.vehicleDetail('V1'),
    gettingStarted: queryKeys.gettingStarted('V1'),
    otherVehicle: queryKeys.fuelList('V2', 0),
    summary: queryKeys.summary(),
  }
  for (const key of Object.values(keys)) client.setQueryData(key, 'x')
  const stale = () =>
    Object.entries(keys)
      .filter(([, key]) => client.getQueryState(key)?.isInvalidated)
      .map(([name]) => name)
      .sort()
  return { client, stale }
}

describe('queryKeys', () => {
  it('차량 하나의 모든 키는 그 차량 키 아래 — 차량 캐시를 한 번에 버릴 수 있게', () => {
    const vehicle = queryKeys.vehicle('V1')
    for (const key of [
      queryKeys.vehicleDetail('V1'),
      queryKeys.maintenanceList('V1', 2, 'TIRE'),
      queryKeys.nextServices('V1'),
      queryKeys.fuelSummary('V1'),
      queryKeys.expenseList('V1', 1),
      queryKeys.renewals('V1'),
      queryKeys.photo('V1', 'P1'),
      queryKeys.gettingStarted('V1'),
      queryKeys.shares('V1'),
    ]) {
      expect(key.slice(0, vehicle.length)).toEqual([...vehicle])
      expect(key.slice(0, 1)).toEqual([...queryKeys.allVehicles()])
    }
  })

  it('여러 차량을 합친 화면은 차량 키 밖 — 차량 캐시를 버려도 따로 산다', () => {
    expect(queryKeys.summary()[0]).not.toBe('vehicles')
    expect(queryKeys.vehicleList(0)[0]).toBe(queryKeys.summary()[0])
  })

  it('차의 정비 종류는 만든 종류 키 아래 — 종류를 바꾸면 함께 무효화', () => {
    expect(queryKeys.vehicleServiceTypes('V1').slice(0, 1)).toEqual([...queryKeys.serviceTypes()])
  })

  it('정비 뒤에는 정비·사진 목록·차량·시작하기·리포트만, 주유·지출·다른 차·홈은 그대로', async () => {
    const { client, stale } = seeded()
    await invalidateAfterMaintenance(client, 'V1')
    expect(stale()).toEqual(['detail', 'gettingStarted', 'maintenanceList', 'nextServices', 'photos', 'report'])
  })

  it('주유 뒤에는 주유·다음 정비(주행거리로 판정이 바뀜)·차량·사진 목록·시작하기·리포트', async () => {
    const { client, stale } = seeded()
    await invalidateAfterFuel(client, 'V1')
    expect(stale()).toEqual(['detail', 'fuelList', 'fuelSummary', 'gettingStarted', 'nextServices', 'photos', 'report'])
  })

  it('지출 뒤에는 지출·사진 목록·리포트만 — 주행거리와 무관', async () => {
    const { client, stale } = seeded()
    await invalidateAfterExpense(client, 'V1')
    expect(stale()).toEqual(['expenseList', 'photos', 'report'])
  })

  it('사진 목록 무효화는 사진 한 장의 내용까지 내려가지 않는다 — 이미 받은 사진을 다시 받지 않게', async () => {
    const { client, stale } = seeded()
    await invalidateAfterFuel(client, 'V1')
    expect(stale()).not.toContain('photo')
  })
})
