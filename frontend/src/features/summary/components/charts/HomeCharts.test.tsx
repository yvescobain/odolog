import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { MonthlyCostChart, TypeCostChart } from '@/features/summary/components/charts/HomeCharts'
import type { MonthlyCost, TypeCost } from '@/features/summary/api/types'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

function month(value: string, maintenanceCost: number, fuelCost: number, count: number): MonthlyCost {
  return { month: value, cost: maintenanceCost + fuelCost, maintenanceCost, fuelCost, expenseCost: 0, count }
}

describe('MonthlyCostChart', () => {
  // vitest globals 가 꺼져 있어 자동 정리가 없음
  afterEach(cleanup)

  it('Tab 으로 지나가는 달 칸마다 화면 낭독기가 읽을 이름이 있다', () => {
    renderWithProviders(
      <MonthlyCostChart
        monthly={[month('2026-09', 30000, 20000, 3), month('2026-10', 0, 0, 0)]}
        currency="KRW"
        energy="주유"
      />,
    )

    // 이름이 없으면 낭독기는 빈 칸을 지나감
    const columns = screen.getAllByRole('img')
    expect(columns).toHaveLength(2)
    expect(columns[0].getAttribute('aria-label')).toBe('2026년 9월 · 3건, 50,000원, 정비 30,000원 · 주유 20,000원')
    expect(columns[1].getAttribute('aria-label')).toBe('2026년 10월 · 0건, 0원')
  })

  it('구성의 주유 단어는 받은 단어를 쓴다(전기차만이면 충전)', () => {
    renderWithProviders(
      <MonthlyCostChart monthly={[month('2026-09', 0, 20000, 1)]} currency="KRW" energy="충전" />,
    )

    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('2026년 9월 · 1건, 20,000원, 정비 0원 · 충전 20,000원')
  })

  it('지출이 있는 달만 구성에 기타를 붙인다', () => {
    renderWithProviders(
      <MonthlyCostChart
        monthly={[{ ...month('2026-09', 30000, 20000, 4), cost: 62000, expenseCost: 12000 }]}
        currency="KRW"
        energy="주유"
      />,
    )

    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      '2026년 9월 · 4건, 62,000원, 정비 30,000원 · 주유 20,000원 · 기타 12,000원',
    )
  })

  it('표의 기타 열은 지출이 있을 때만', () => {
    const { unmount } = renderWithProviders(
      <MonthlyCostChart monthly={[month('2026-09', 30000, 20000, 2)]} currency="KRW" energy="주유" />,
    )
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['월', '건수', '정비', '주유', '합계'])
    unmount()

    renderWithProviders(
      <MonthlyCostChart
        monthly={[{ ...month('2026-09', 30000, 20000, 3), cost: 62000, expenseCost: 12000 }]}
        currency="KRW"
        energy="주유"
      />,
    )
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['월', '건수', '정비', '주유', '기타', '합계'])
  })
})

describe('TypeCostChart', () => {
  afterEach(cleanup)

  const entry = (type: TypeCost['type'], cost: number, count: number, pricedCount: number): TypeCost => ({ type, cost, count, pricedCount, customTypeName: null })

  it('금액을 안 적은 종류는 기호 대신 글자로 말하고, 전부 그렇다면 채우는 법을 알린다', () => {
    renderWithProviders(<TypeCostChart energy="주유" byType={[entry('ENGINE_OIL', 0, 1, 0)]} currency="KRW" hasRecords />)

    expect(screen.getByText('금액 미입력')).toBeTruthy()
    expect(screen.queryByText('—')).toBeNull()
    expect(screen.getByText('정비 기록에 비용을 적으면 여기서 종류별로 더해 보여 드립니다.')).toBeTruthy()
  })

  it('일부만 금액이 있으면 합계에서 뺀 건수를 밝히고 안내는 숨긴다', () => {
    renderWithProviders(<TypeCostChart energy="주유" byType={[entry('ENGINE_OIL', 80000, 3, 1)]} currency="KRW" hasRecords />)

    expect(screen.getByText('80,000원')).toBeTruthy()
    expect(screen.getByText(/금액 미입력 2건 제외/)).toBeTruthy()
    expect(screen.queryByText(/비용을 적으면/)).toBeNull()
  })
})

describe('HomeCharts 세부', () => {
  afterEach(cleanup)

  it('말풍선은 앞 두 칸은 왼쪽, 끝 두 칸은 오른쪽, 가운데는 가운데에 붙는다', () => {
    const months = ['01', '02', '03', '04', '05', '06'].map((m) => month(`2026-${m}`, 10000, 0, 1))
    renderWithProviders(<MonthlyCostChart monthly={months} currency="KRW" energy="주유" />)

    const columns = screen.getAllByRole('img')
    const alignOf = (column: HTMLElement) => {
      const tooltip = [...column.querySelectorAll('div')].find((el) => /left-0|right-0|left-1\/2/.test(el.className))
      return tooltip?.className.match(/left-0|right-0|left-1\/2/)?.[0]
    }
    expect(columns.map(alignOf)).toEqual(['left-0', 'left-0', 'left-1/2', 'left-1/2', 'right-0', 'right-0'])
  })

  it('종류별이 비었는데 기록은 있으면 다른 통화뿐이라고, 기록도 없으면 없다고', () => {
    renderWithProviders(<TypeCostChart energy="주유" byType={[]} currency="USD" hasRecords />)
    expect(screen.getByText(/통화가 USD 인 정비 비용이 없습니다/)).toBeTruthy()
    cleanup()

    renderWithProviders(<TypeCostChart energy="주유" byType={[]} currency="USD" hasRecords={false} />)
    expect(screen.getByText('아직 등록된 정비 이력이 없습니다.')).toBeTruthy()
  })
})
