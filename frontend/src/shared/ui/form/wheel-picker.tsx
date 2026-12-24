import { useCallback, useEffect, useId, useLayoutEffect, useRef } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'

import { useMediaQuery } from '@/shared/lib/hooks/useMediaQuery'
import { cn } from '@/shared/ui/cn'
import { WHEEL_ROW } from '@/shared/ui/form/wheel-size'

// beUI Wheel Picker(MIT, public/third-party-licenses.txt)를 옮겨 고친 것
// 원본과 다른 점: motion 의존 없음, 값은 손을 뗀 뒤 한 번만, 줄을 눌러 고르기, listbox 의미

/** 가운데 위아래로 보이는 줄 수 */
const SIDE_ROWS = 2

// 원통 모양. 지평선(90도) 너머의 줄은 숨김
const HORIZON = SIDE_ROWS + 1
const ROW_ANGLE = 90 / HORIZON
const RADIUS = WHEEL_ROW / Math.tan((ROW_ANGLE * Math.PI) / 180)
const WHEEL_HEIGHT = Math.round(
  2 * RADIUS * Math.sin((SIDE_ROWS * ROW_ANGLE * Math.PI) / 180) + WHEEL_ROW,
)

/** 관성. 줄/ms², 줄/ms */
const DECELERATION = 0.00042
const MAX_VELOCITY = 0.18
/** 놓는 순간의 속도를 재는 구간(ms) */
const VELOCITY_WINDOW = 90
/** 마우스 휠 1px 이 굴리는 줄 수, 멈췄다고 보는 시간(ms) */
const WHEEL_SENSITIVITY = 0.012
const WHEEL_SETTLE = 110
/** 이만큼 움직여야 끌기. 그 안이면 누르기(px) */
const DRAG_THRESHOLD = 4

/** 살짝 지나쳤다 돌아와 멈춤 */
const BACK = 1.35
const easeOutBack = (p: number) => 1 + (BACK + 1) * (p - 1) ** 3 + BACK * (p - 1) ** 2

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high))

interface Drag {
  startY: number
  startScroll: number
  moved: boolean
  samples: [y: number, time: number][]
}

export interface WheelOption<T extends string | number> {
  value: T
  label: string
}

/** 3D 원통 휠 한 칸. 끌기·마우스 휠·화살표·줄 누르기. 여럿을 나란히 놓아 날짜로 씀 */
export function WheelPicker<T extends string | number>({
  options,
  value,
  suffix = '',
  ariaLabel,
  onChange,
}: {
  options: WheelOption<T>[]
  value: T
  /** 숫자 뒤 단위(년·월·일) */
  suffix?: string
  ariaLabel: string
  /** 손을 뗀 뒤 멈출 자리로 한 번. 도중에 부르면 2월을 스치기만 해도 31일이 28일로 깎임 */
  onChange: (value: T) => void
}) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const optionId = useId()
  const last = options.length - 1
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )

  const rootRef = useRef<HTMLDivElement>(null)
  const drumRef = useRef<HTMLDivElement>(null)
  const bandRef = useRef<HTMLDivElement>(null)
  /** 지금 위치(줄 단위 소수). 두 원통이 함께 씀 */
  const scroll = useRef(index)
  /** 굴러가 멈출 줄. 멈춰 있으면 지금 줄 */
  const goal = useRef(index)
  const frame = useRef(0)
  const settleTimer = useRef(0)
  const drag = useRef<Drag | null>(null)
  /** 끌고 난 뒤 따라오는 click 무시 */
  const dragged = useRef(false)

  const paint = useCallback((position: number) => {
    for (const drum of [drumRef.current, bandRef.current]) {
      if (drum === null) continue
      drum.style.transform = `translateZ(${-RADIUS}px) rotateX(${ROW_ANGLE * position}deg)`
      for (const [row, node] of Array.from(drum.children).entries()) {
        const next = Math.abs(row - position) > HORIZON ? 'hidden' : 'visible'
        const style = (node as HTMLElement).style
        // 바뀔 때만 씀. 매 프레임 쓰면 폰에서 끊김
        if (style.visibility !== next) style.visibility = next
      }
    }
  }, [])

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current)
    window.clearTimeout(settleTimer.current)
  }, [])

  const glide = useCallback(
    (to: number, duration: number) => {
      stop()
      goal.current = to
      const from = scroll.current
      const start = performance.now()
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration)
        scroll.current = progress === 1 ? to : from + (to - from) * easeOutBack(Math.max(0, progress))
        paint(scroll.current)
        if (progress < 1) frame.current = requestAnimationFrame(tick)
      }
      // 동작 줄이기면 굴러가는 연출 없이 그 자리로
      if (reduced || from === to) {
        scroll.current = to
        paint(to)
      } else {
        frame.current = requestAnimationFrame(tick)
      }
    },
    [paint, reduced, stop],
  )

  /** 멈출 줄을 정하고 값은 바로 알림. 굴러가는 사이 저장을 눌러도 고른 값이 들어감 */
  const settle = useCallback(
    (to: number, duration: number) => {
      const row = clamp(to, 0, last)
      glide(row, duration)
      const next = options[row]
      if (next !== undefined && next.value !== value) onChange(next.value)
    },
    [glide, last, onChange, options, value],
  )

  // 첫 그림과 밖에서 바뀐 값(31일 → 28일). 이미 그 줄로 굴러가는 중이면 그대로 둠
  useLayoutEffect(() => {
    if (drag.current !== null) return
    if (goal.current === index) paint(scroll.current)
    else glide(index, 260)
  }, [index, last, glide, paint])

  useEffect(() => stop, [stop])

  // 마우스 휠. React 의 onWheel 은 passive 라 바깥 페이지가 같이 움직이는 것을 못 막음
  const onWheelRef = useRef<(event: WheelEvent) => void>(() => {})
  useEffect(() => {
    onWheelRef.current = (event) => {
      event.preventDefault()
      stop()
      const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      scroll.current = clamp(scroll.current + pixels * WHEEL_SENSITIVITY, 0, last)
      paint(scroll.current)
      settleTimer.current = window.setTimeout(() => settle(Math.round(scroll.current), 240), WHEEL_SETTLE)
    }
  })
  useEffect(() => {
    const root = rootRef.current
    if (root === null) return
    const listener = (event: WheelEvent) => onWheelRef.current(event)
    root.addEventListener('wheel', listener, { passive: false })
    return () => root.removeEventListener('wheel', listener)
  }, [])

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    stop()
    dragged.current = false
    drag.current = {
      startY: event.clientY,
      startScroll: scroll.current,
      moved: false,
      samples: [[event.clientY, event.timeStamp]],
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (current === null || !event.isPrimary) return
    const distance = current.startY - event.clientY
    if (!current.moved) {
      if (Math.abs(distance) < DRAG_THRESHOLD) return
      current.moved = true
      dragged.current = true
      // 끌기가 확실해진 뒤에 잡음. 처음부터 잡으면 click 이 줄이 아니라 휠 전체로 감
      event.currentTarget.setPointerCapture?.(event.pointerId)
    }
    current.samples.push([event.clientY, event.timeStamp])
    if (current.samples.length > 8) current.samples.shift()

    let next = current.startScroll + distance / WHEEL_ROW
    // 끝을 넘으면 뻑뻑하게
    if (next < 0) next *= 0.3
    else if (next > last) next = last + (next - last) * 0.3
    scroll.current = next
    paint(next)
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (current === null) return
    drag.current = null

    const from = scroll.current
    // 굴러가던 것을 눌러 세우기만 한 경우도 가까운 줄로
    if (!current.moved || from < 0 || from > last) {
      settle(Math.round(from), 260)
      return
    }
    const latest = current.samples[current.samples.length - 1]
    const first = current.samples.find(([, time]) => latest[1] - time <= VELOCITY_WINDOW) ?? latest
    const elapsed = latest[1] - first[1]
    // 멈춘 채 들고 있다 놓으면 앞서 끌던 속도로 튕기지 않게
    const held = event.timeStamp - latest[1] > VELOCITY_WINDOW
    const velocity =
      elapsed > 0 && !held ? clamp((first[0] - latest[0]) / WHEEL_ROW / elapsed, -MAX_VELOCITY, MAX_VELOCITY) : 0
    const coast = (velocity * Math.abs(velocity)) / (2 * DECELERATION)
    const to = clamp(Math.round(from + coast), 0, last)
    settle(to, clamp(Math.sqrt(Math.abs(to - from)) * 300 + 240, 280, 1700))
  }

  function handleKeyDown(event: KeyboardEvent) {
    const to = { ArrowUp: goal.current - 1, ArrowDown: goal.current + 1, Home: 0, End: last }[event.key]
    if (to === undefined) return
    event.preventDefault()
    settle(to, 300)
  }

  const rows = (crisp: boolean) =>
    options.map((option, row) => (
      <div
        key={option.value}
        {...(!crisp && {
          id: `${optionId}-${option.value}`,
          role: 'option',
          'aria-selected': option.value === value,
          // 화면 낭독기의 두 번 탭도 여기로 옴
          onClick: () => {
            if (!dragged.current) settle(row, 300)
          },
        })}
        className={cn(
          'absolute inset-x-0 flex items-center justify-center text-base tabular-nums backface-hidden',
          crisp ? 'font-medium text-strong' : 'text-muted-foreground',
        )}
        style={{
          top: -WHEEL_ROW / 2,
          height: WHEEL_ROW,
          transform: `rotateX(${-ROW_ANGLE * row}deg) translateZ(${RADIUS}px)`,
        }}
      >
        {option.label}
        {suffix !== '' && <span className="ml-0.5 text-unit text-muted-foreground">{suffix}</span>}
      </div>
    ))

  const drumClass = 'absolute inset-x-0 top-1/2 h-0 transform-3d will-change-transform'

  return (
    <div
      ref={rootRef}
      role="listbox"
      aria-label={ariaLabel}
      aria-activedescendant={options[index] && `${optionId}-${options[index].value}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      // touch-none: 손가락으로 굴리는 동안 페이지가 따라 움직이지 않게
      className="relative flex-1 cursor-grab touch-none rounded-lg outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
      style={{ height: WHEEL_HEIGHT }}
    >
      {/* 흐려지는 가장자리는 안쪽 층에. 바깥에 걸면 포커스 링까지 흐려짐 */}
      <div
        role="presentation"
        className="absolute inset-0 overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,#000_22%,#000_78%,transparent)]"
        style={{ perspective: 1000 }}
      >
        <div ref={drumRef} role="presentation" className={drumClass}>
          {rows(false)}
        </div>
      </div>

      {/* 가운데 줄만 진하게. 같은 원통을 한 줄 높이로 잘라 겹침 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden"
        style={{ height: WHEEL_ROW, perspective: 1000 }}
      >
        <div ref={bandRef} className={drumClass}>
          {rows(true)}
        </div>
      </div>
    </div>
  )
}
