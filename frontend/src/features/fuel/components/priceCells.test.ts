import { describe, expect, it } from 'vitest'

import { editCell, startCells } from '@/features/fuel/components/priceCells'
import type { PriceCell } from '@/features/fuel/components/priceCells'

const WON = { volume: 2, cost: 0, price: 0 }
const EMPTY = startCells('', '', WON)

function type(...steps: [PriceCell, string][]) {
  return steps.reduce((cells, [cell, text]) => editCell(cells, cell, text, WON), EMPTY)
}

describe('priceCells', () => {
  it('셋 중 둘을 적으면 나머지를 채운다', () => {
    expect(type(['cost', '50000'], ['price', '1650']).volume).toBe('30.3')
    expect(type(['volume', '40'], ['price', '1650']).cost).toBe('66000')
    expect(type(['volume', '40'], ['cost', '66000']).price).toBe('1650')
    expect(type(['cost', '50000'])).toMatchObject({ volume: '', price: '' })
  })

  it('한 글자씩 쳐도 끝까지 따라간다 — 중간에 계산한 값을 직접 적은 것으로 보지 않는다', () => {
    const cells = type(['price', '1650'], ['volume', '4'], ['volume', '40'], ['volume', '40.5'])
    expect(cells.cost).toBe('66825')
  })

  it('셋째 칸까지 직접 적으면 가장 먼저 적은 칸이 바뀐다', () => {
    const cells = type(['volume', '40'], ['cost', '60000'], ['price', '1600'])
    expect(cells).toMatchObject({ cost: '60000', price: '1600', volume: '37.5' })
  })

  it('비운 칸은 되채우지 않고, 근거가 사라진 계산값도 비운다', () => {
    const both = type(['cost', '50000'], ['price', '1650'])
    expect(editCell(both, 'volume', '', WON)).toMatchObject({ volume: '', cost: '50000', price: '1650' })
    expect(editCell(both, 'price', '', WON)).toMatchObject({ volume: '', cost: '50000', price: '' })
  })

  it('0 이나 잘못된 값으로는 계산하지 않는다', () => {
    expect(type(['cost', '50000'], ['price', '0']).volume).toBe('')
    expect(type(['cost', '0'], ['price', '1650']).volume).toBe('')
    expect(type(['cost', '0'], ['volume', '10']).price).toBe('0')
  })

  it('저장된 기록은 단가를 채운 채 시작하고, 단가를 고치면 주유량이 바뀐다', () => {
    const saved = startCells('35.4', '60000', WON)
    expect(saved.price).toBe('1695')
    expect(editCell(saved, 'price', '1500', WON)).toMatchObject({ volume: '40', cost: '60000' })
  })
})
