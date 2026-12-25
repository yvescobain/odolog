import { useEffect, useRef, useState } from 'react'

import type { BodyType } from '@/features/vehicles/api/types'
import type { CarLook, CarRenderer } from '@/features/vehicles/components/car/carRenderer'
import { useI18n } from '@/shared/i18n/I18nContext'
import { swatchVar } from '@/shared/lib/paint'
import type { PaintColor } from '@/shared/lib/paint'
import { useTheme } from '@/shared/theme/ThemeContext'
import { cn } from '@/shared/ui/cn'

/** 색을 안 고른 차. 어느 색도 아니라는 뜻의 무채색 */
const NO_COLOR: PaintColor = 'SILVER'

/** 견본과 같은 값을 index.css 에서 읽음. 두 벌로 두지 않으려고 */
function paintValue(color: PaintColor): string {
  return getComputedStyle(document.documentElement).getPropertyValue(swatchVar(color).slice(4, -1)).trim() || '#b9bec5'
}

/**
 * 차 종류의 3D 그림에 차 색을 입힌 것. 끌거나 좌우 화살표로 돌림(위아래로 밀면 화면이 스크롤됨)
 * 그리는 코드는 지연 조각. 못 받거나 WebGL2 가 없으면 자리째 사라지고 화면은 그대로
 */
export function CarStage({
  bodyType,
  color,
  className,
}: {
  bodyType: BodyType
  color: PaintColor | null
  className?: string
}) {
  const { t } = useI18n()
  const { resolved } = useTheme()
  const hostRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<CarRenderer | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const look: CarLook = { bodyType, paint: paintValue(color ?? NO_COLOR), dark: resolved === 'dark' }
  // 조각을 받는 사이 바뀐 종류·색으로 시작하게
  const lookRef = useRef(look)

  useEffect(() => {
    lookRef.current = look
    rendererRef.current?.update(look)
  })

  useEffect(() => {
    let left = false
    import('@/features/vehicles/components/car/carRenderer').then(
      ({ createCarRenderer }) => {
        if (left || hostRef.current === null) return
        rendererRef.current = createCarRenderer(hostRef.current, lookRef.current)
        if (rendererRef.current === null) setUnavailable(true)
      },
      () => {
        if (!left) setUnavailable(true)
      },
    )
    return () => {
      left = true
      rendererRef.current?.destroy()
      rendererRef.current = null
    }
  }, [])

  if (unavailable) return null
  const name = t.vehicles.form.bodyTypes[bodyType]

  return (
    <div
      ref={hostRef}
      role="img"
      // 키보드로도 돌릴 수 있어 포커스를 받음
      tabIndex={0}
      aria-label={t.vehicles.car.label(color === null ? name : `${name}, ${t.vehicles.form.colors[color]}`)}
      className={cn(
        'cursor-grab touch-pan-y rounded-xl outline-none select-none focus-visible:ring-3 focus-visible:ring-ring active:cursor-grabbing',
        className,
      )}
    />
  )
}
