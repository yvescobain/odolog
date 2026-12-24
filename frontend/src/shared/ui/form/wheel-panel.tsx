import { useRef } from 'react'
import type { ReactNode } from 'react'

import { WHEEL_ROW } from '@/shared/ui/form/wheel-size'

/** 칸 아래로 펼쳐지는 휠 상자. 안에 WheelPicker 를 하나 이상 나란히 */
export function WheelPanel({ id, children }: { id: string; children: ReactNode }) {
  const wheelRef = useRef<HTMLDivElement>(null)

  return (
    // 펼침 연출. 닫을 때는 없음
    // 다 펼친 뒤 휠을 화면 안으로. 연 순간은 높이가 0 이라 이미 보인다고 판단함
    // block: 'nearest' 로 필요할 때만 이동. 줄인 동작에서도 0.01ms 연출이라 끝 이벤트는 옴
    <div
      id={id}
      className="form-open"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) {
          wheelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        }
      }}
    >
      <div>
        <div ref={wheelRef} className="relative mt-2 flex rounded-xl border border-border bg-fill">
          {/* 가운데 선택 띠. pointer-events 없음 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1.5 top-1/2 -translate-y-1/2 rounded-lg border border-border bg-wash"
            style={{ height: WHEEL_ROW }}
          />
          {children}
        </div>
      </div>
    </div>
  )
}
