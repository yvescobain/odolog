import { useEffect } from 'react'

/** 주소창이 접히고 펴지는 변화(100px 안팎)와 가르는 높이 */
const MIN_KEYBOARD_HEIGHT = 150
/** 펼침 연출·브라우저의 자동 스크롤이 끝나기를 기다리는 한도 */
const SETTLE_LIMIT_MS = 900
const STILL_FRAMES = 4

/** 키보드를 부르는 칸인지. 체크박스·파일·고르기 칸은 키보드가 없음 */
export function opensKeyboard(target: EventTarget | null): target is HTMLElement {
  if (target instanceof HTMLTextAreaElement) return !target.disabled && !target.readOnly
  return (
    target instanceof HTMLInputElement &&
    !target.disabled &&
    !target.readOnly &&
    ['text', 'email', 'password', 'number', 'search', 'tel', 'url'].includes(target.type)
  )
}

/** 칸을 보이는 자리의 가운데로 옮길 거리. 보이는 자리보다 큰 칸은 위쪽을 맞춤 */
export function centeringDelta(
  field: { top: number; height: number },
  visible: { top: number; bottom: number },
) {
  const room = visible.bottom - visible.top
  if (field.height > room) return field.top - visible.top
  return field.top + field.height / 2 - (visible.top + room / 2)
}

/** 칸을 감싼 폼이 펼쳐지는 중인지. 그동안은 칸이 멈춰 보여도 아직 제자리가 아님 */
function isUnfolding(field: HTMLElement) {
  return document
    .getAnimations()
    .some(({ playState, effect }) => playState === 'running' && effect instanceof KeyframeEffect && effect.target?.contains(field))
}

/**
 * 터치 기기에서 키보드가 올라오면 입력하는 칸을 헤더와 키보드 사이 가운데로
 * 칸을 고를 때 한 번만. 적는 동안이나 손으로 스크롤한 뒤에는 움직이지 않음
 * 키보드 높이는 visualViewport 로 앎. 외장 키보드처럼 화면이 안 줄면 아무것도 안 함
 */
export function useKeyboardCentering() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport || typeof window.matchMedia !== 'function' || !window.matchMedia('(pointer: coarse)').matches) return

    let width = viewport.width * viewport.scale
    let fullHeight = viewport.height * viewport.scale
    let waiting: HTMLElement | null = null
    let frame = 0

    // 손가락으로 확대하면 보이는 높이가 줄어듦. 배율을 곱해 키보드와 가름
    const keyboardHeight = () => fullHeight - viewport.height * viewport.scale
    const keyboardOpen = () => keyboardHeight() > MIN_KEYBOARD_HEIGHT

    function cancel() {
      cancelAnimationFrame(frame)
      waiting = null
    }

    function center(field: HTMLElement) {
      // 확대해서 보는 중이면 보던 자리를 지킴
      if (viewport!.scale > 1.01) return
      const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
      const top = Math.max(viewport!.offsetTop, header)
      const delta = centeringDelta(field.getBoundingClientRect(), {
        top,
        bottom: viewport!.offsetTop + viewport!.height,
      })
      if (Math.abs(delta) < 8) return
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollBy({ top: delta, behavior: reduce ? 'auto' : 'smooth' })
    }

    /** 칸이 멈출 때까지 기다렸다 한 번에. 움직이는 중에 재면 엉뚱한 자리로 감 */
    function centerWhenStill() {
      cancelAnimationFrame(frame)
      const started = performance.now()
      let last = Number.NaN
      let still = 0
      const check = () => {
        if (waiting === null) return
        const top = waiting.getBoundingClientRect().top
        still = Math.abs(top - last) < 0.5 && !isUnfolding(waiting) ? still + 1 : 0
        last = top
        if (still >= STILL_FRAMES || performance.now() - started > SETTLE_LIMIT_MS) {
          const field = waiting
          waiting = null
          center(field)
        } else {
          frame = requestAnimationFrame(check)
        }
      }
      frame = requestAnimationFrame(check)
    }

    function onFocusIn(event: FocusEvent) {
      cancel()
      if (!opensKeyboard(event.target)) return
      waiting = event.target
      // 다음 칸으로 넘어간 때는 이미 열려 있어 크기 변화가 안 옴
      if (keyboardOpen()) centerWhenStill()
    }

    function onResize() {
      const nextWidth = viewport!.width * viewport!.scale
      const nextHeight = viewport!.height * viewport!.scale
      // 화면을 돌리면 기준 높이부터 다시
      if (Math.abs(nextWidth - width) > 1) {
        width = nextWidth
        fullHeight = nextHeight
      }
      fullHeight = Math.max(fullHeight, nextHeight)

      if (keyboardOpen()) {
        // 맨 아래 칸도 가운데까지 올라올 자리. body 의 아래 여백(index.css)
        document.documentElement.style.setProperty('--keyboard-inset', `${Math.round(keyboardHeight())}px`)
        if (waiting !== null) centerWhenStill()
      } else {
        document.documentElement.style.removeProperty('--keyboard-inset')
      }
    }

    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', cancel)
    // 기다리는 사이 손으로 옮기면 그 자리를 지킴
    document.addEventListener('touchmove', cancel, { passive: true })
    viewport.addEventListener('resize', onResize)
    return () => {
      cancel()
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', cancel)
      document.removeEventListener('touchmove', cancel)
      viewport.removeEventListener('resize', onResize)
      document.documentElement.style.removeProperty('--keyboard-inset')
    }
  }, [])
}
