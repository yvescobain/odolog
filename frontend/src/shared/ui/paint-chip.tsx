import { swatchVar } from '@/shared/lib/paint'
import type { PaintColor } from '@/shared/lib/paint'
import { cn } from '@/shared/ui/cn'

/** 도장 견본. 왼쪽 위에서 빛을 받고 아래가 돌아선 작은 곡면. 색 이름은 옆 글자가 말하므로 장식 */
export function PaintChip({ color, className }: { color: PaintColor; className?: string }) {
  const base = swatchVar(color)
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block shrink-0 rounded-full border border-border-strong', className)}
      style={{
        background: [
          `radial-gradient(circle at 34% 24%, color-mix(in oklab, ${base}, white 60%), transparent 46%)`,
          `radial-gradient(circle at 40% 30%, transparent 42%, color-mix(in oklab, ${base}, black 32%) 105%)`,
          base,
        ].join(', '),
      }}
    />
  )
}
