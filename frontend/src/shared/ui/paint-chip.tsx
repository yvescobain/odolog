import { swatchVar } from '@/shared/lib/paint'
import type { PaintColor } from '@/shared/lib/paint'
import { cn } from '@/shared/ui/cn'

/** 차 색 견본. 단색 원. 검정은 테두리를 더 밝게 — 다크 바닥에서 색 없음의 빈 고리로 보이지 않게. 색 이름은 옆 글자가 말하므로 장식 */
export function PaintChip({ color, className }: { color: PaintColor; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block shrink-0 rounded-full border', color === 'BLACK' ? 'border-faint' : 'border-border-strong', className)}
      style={{ backgroundColor: swatchVar(color) }}
    />
  )
}
