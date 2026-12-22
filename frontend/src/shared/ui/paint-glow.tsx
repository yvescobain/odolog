import type { CSSProperties } from 'react'

import { LIGHTS, PLACEMENTS, falloff, paintLevelVar, paintVar, paintsToShow } from '@/shared/lib/paint'
import type { Light, PaintColor, Span } from '@/shared/lib/paint'
import { cn } from '@/shared/ui/cn'

/** 가장자리가 보이지 않는 곡선을 열 칸으로 */
const STOPS = Array.from({ length: 11 }, (_, i) => i / 10)

/** 폭은 가장 가까운 @container 기준. 음수면 0 에 가까운 쪽이 상한 */
function span({ cqw, rem }: Span, scale: number, zoom: number) {
  return `${cqw < 0 ? 'max' : 'min'}(${cqw * scale}cqw, ${rem * scale * zoom}rem)`
}

/** 빛의 모양. 색은 배경색, 모양은 마스크로 나눠 색만 부드럽게 바뀜 */
function lightMask(light: Light, shift: Span, scale: number, zoom: number) {
  const stops = STOPS.map((t) => `rgb(0 0 0 / ${(light.alpha * falloff(t)).toFixed(4)}) ${t * 100}%`).join(', ')
  const center = `calc(50% + ${span(light.x, 1, zoom)} + ${span(shift, 1, zoom)}) ${light.y * zoom}rem`
  return `radial-gradient(${span(light.rx, scale, zoom)} ${span(light.ry, scale, zoom)} at ${center}, ${stops})`
}

/** 차 한 대의 빛 세 겹 */
function CarLight({ color, index, count, zoom }: { color: PaintColor | null; index: number; count: number; zoom: number }) {
  const { x, scale, strength } = PLACEMENTS[count][index]
  return (
    <div
      className="absolute inset-0 transition-opacity duration-700 ease-apple"
      style={{ opacity: color === null ? 0 : `calc(${paintLevelVar(color)} * var(--paint-scale) * ${strength})` }}
    >
      {LIGHTS.map((light) => {
        const mask = lightMask(light, x, scale, zoom)
        const style: CSSProperties = { maskImage: mask, WebkitMaskImage: mask }
        if (color !== null) style.backgroundColor = paintVar(color, light.tone)
        return (
          <div
            key={light.tone}
            className="absolute inset-0 transition-[background-color] duration-700 ease-apple"
            style={style}
          />
        )
      })}
    </div>
  )
}

/**
 * 빛만. 놓이는 상자를 채움
 * 색이 없어도 자리는 둠. 색을 고르는 순간 켜지고 바뀌는 것이 이어져 보이게
 */
function PaintLight({ colors, zoom = 1, className }: { colors: (string | null)[]; zoom?: number; className?: string }) {
  const shown = paintsToShow(colors)
  const lights: (PaintColor | null)[] = shown.length === 0 ? [null] : shown

  return (
    <div aria-hidden="true" className={cn('@container pointer-events-none absolute overflow-hidden', className)}>
      {lights.map((color, index) => (
        <CarLight key={index} color={color} index={index} count={lights.length} zoom={zoom} />
      ))}
      {shown.length > 0 && (
        <div className="paint-grain absolute inset-0 [mask-image:linear-gradient(black,transparent)] opacity-[0.05]" />
      )}
    </div>
  )
}

/**
 * 화면 위쪽에 번지는 차 색 빛(DESIGN 3 의 예외)
 * 위치의 기준은 문서 맨 위. 조상에 position·transform 을 두면 그 상자 기준으로 옮겨감
 */
export function PaintGlow({ colors }: { colors: (string | null)[] }) {
  return <PaintLight colors={colors} className="paint-depth inset-x-0 top-0 -z-10 h-[30rem]" />
}

/** 고르는 자리의 미리보기. 화면 위쪽을 3분의 1로 줄인 같은 빛 */
export function PaintPreview({ color }: { color: string | null }) {
  return <PaintLight colors={[color]} zoom={0.36} className="inset-0" />
}
