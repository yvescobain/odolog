/** 주유 폼의 세 칸. 단가는 계산용이라 저장하지 않음 */
export type PriceCell = 'volume' | 'cost' | 'price'

export interface PriceCells {
  volume: string
  cost: string
  price: string
  /** 직접 적은 칸. 최근 순으로 둘까지, 나머지 한 칸은 계산한 값 */
  typed: PriceCell[]
}

/** 칸마다 계산한 값의 소수 자리 */
export type CellDigits = Record<PriceCell, number>

const CELLS: PriceCell[] = ['volume', 'cost', 'price']

/** 저장된 값에서 시작. 둘 다 있으면 단가를 채워 둠 */
export function startCells(volume: string, cost: string, digits: CellDigits): PriceCells {
  const empty: PriceCells = { volume: '', cost: '', price: '', typed: [] }
  return editCell(editCell(empty, 'volume', volume, digits), 'cost', cost, digits)
}

/**
 * 한 칸을 고친 결과. 마지막에 직접 적은 두 칸으로 나머지를 다시 계산
 * 비운 칸은 되채우지 않음. 모르는 값으로 두려는 것일 수 있음. iOS PriceCells 와 같은 규칙
 */
export function editCell(cells: PriceCells, cell: PriceCell, text: string, digits: CellDigits): PriceCells {
  const others = cells.typed.filter((typed) => typed !== cell)
  const typed = text === '' ? others : [cell, ...others].slice(0, 2)
  const next: PriceCells = { ...cells, typed, [cell]: text }

  for (const auto of CELLS) {
    if (auto === cell || typed.includes(auto)) continue
    next[auto] = typed.length === 2 ? calculate(next, auto, digits[auto]) : ''
  }
  return next
}

/** 0 으로 나누기·0 이하의 양은 빈 칸 */
function calculate(cells: PriceCells, target: PriceCell, digits: number) {
  const volume = Number(cells.volume)
  const cost = Number(cells.cost)
  const price = Number(cells.price)
  const value = target === 'volume' ? cost / price : target === 'cost' ? volume * price : cost / volume

  const scale = 10 ** digits
  const rounded = Math.round(value * scale) / scale
  if (!Number.isFinite(rounded) || (target === 'volume' && rounded <= 0)) return ''
  return String(rounded)
}
