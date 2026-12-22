import { useState } from 'react'

/** 접었을 때 보이는 행 수 */
export const FOLD_SIZE = 3

/**
 * 긴 기록 목록을 최근 몇 건만 보이게 접음. 뒤 카드가 한참 아래로 밀리지 않게
 * 방금 저장한 행이 접힌 쪽에 들어가면 저절로 펼침. 안 보이면 저장 실패로 오해해 다시 적음
 */
export function useFoldedRows<R extends { id: string }>({
  items,
  total,
  enabled = true,
}: {
  /** 지금 쪽의 행. 아직 못 받았으면 undefined */
  items: R[] | undefined
  total: number
  /** 거르는 중이면 끔. 찾는 사람에게는 전부 */
  enabled?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  // 방금 저장한 행. 고친 것은 id, 새것은 id 를 몰라 저장 전의 id 들
  const [saved, setSaved] = useState<{ id: string } | { known: ReadonlySet<string> } | null>(null)

  if (saved !== null && items !== undefined && !expanded) {
    const index = items.findIndex((item) => ('id' in saved ? item.id === saved.id : !saved.known.has(item.id)))
    if (index >= FOLD_SIZE) {
      setExpanded(true)
      setSaved(null)
    } else if (index >= 0 && 'known' in saved) {
      setSaved(null)
    }
  }

  const foldable = enabled && total > FOLD_SIZE
  const folded = foldable && !expanded

  return {
    foldable,
    folded,
    /** 그릴 행. 순번 계산은 items 전체로 */
    rows: items === undefined ? [] : folded ? items.slice(0, FOLD_SIZE) : items,
    toggle: () => setExpanded((current) => !current),
    /** 저장 직후에. 새 기록이면 null */
    watch: (editedId: string | null) =>
      setSaved(editedId === null ? { known: new Set(items?.map((item) => item.id)) } : { id: editedId }),
  }
}
