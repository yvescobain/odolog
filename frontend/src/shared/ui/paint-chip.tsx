import { PAINT_FINISH, swatchVar } from '@/shared/lib/paint'
import type { PaintColor, PaintFinish } from '@/shared/lib/paint'
import { cn } from '@/shared/ui/cn'

const white = (alpha: number) => `rgb(255 255 255 / ${alpha})`

/**
 * 마감마다 다른 빛(iOS PaintChip.swift 와 같은 숫자)
 * spot 조명이 맺힌 점, bloom 그 둘레로 번진 빛, lift 밝은 쪽, shade 돌아선 쪽, rim 아래 가장자리에 도는 빛
 */
const FINISH: Record<PaintFinish, { spot: number; bloom: number; lift: number; shade: number; rim: number }> = {
  pearl: { spot: 0.9, bloom: 0.6, lift: 60, shade: 17, rim: 0.7 },
  // 금속 가루가 빛을 흩어 점은 약하고 넓게 번짐
  metallic: { spot: 0.38, bloom: 0.46, lift: 26, shade: 46, rim: 0.34 },
  // 젖은 듯한 투명 코팅. 작고 또렷한 점과 깊은 그늘
  gloss: { spot: 0.92, bloom: 0.2, lift: 12, shade: 48, rim: 0.2 },
}

/** 도장 견본. 왼쪽 위 조명을 받는 작은 구슬. 색 이름은 옆 글자가 말하므로 장식 */
export function PaintChip({ color, className }: { color: PaintColor; className?: string }) {
  const base = swatchVar(color)
  const finish = PAINT_FINISH[color]
  const { spot, bloom, lift, shade, rim } = FINISH[finish]
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block shrink-0 rounded-full border border-border-strong', className)}
      style={{
        background: [
          `radial-gradient(20% 14% at 35% 22%, ${white(spot)}, ${white(spot * 0.55)} 45%, ${white(0)})`,
          `radial-gradient(56% 48% at 36% 25%, ${white(bloom)}, ${white(0)})`,
          // 펄만. 돌아선 쪽에 옅은 분홍·하늘빛
          ...(finish === 'pearl' ? ['linear-gradient(130deg, rgb(255 206 220 / 0) 40%, rgb(255 206 220 / 0.38) 62%, rgb(178 204 255 / 0.5))'] : []),
          `radial-gradient(circle at 42% 38%, ${white(0)} 56%, ${white(rim)} 82%)`,
          `radial-gradient(circle at 37% 28%, color-mix(in oklab, ${base}, white ${lift}%), ${base} 38%, color-mix(in oklab, ${base}, black ${shade}%) 82%)`,
        ].join(', '),
        backgroundOrigin: 'border-box',
      }}
    />
  )
}
