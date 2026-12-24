import { useEffect, useState } from 'react'

const WAKE_EVENTS = ['pointermove', 'pointerdown', 'scroll', 'keydown'] as const

/**
 * 손을 댄 지 ms 가 지났는지. 마우스·터치·스크롤·키를 만지면 다시 깨어남
 * wakeOn 이 바뀌어도 처음부터(상태가 바뀐 캐릭터가 그 표정까지는 움직이게)
 */
export function useIdle(ms: number, wakeOn: string): boolean {
  const [idle, setIdle] = useState(false)
  const [seen, setSeen] = useState(wakeOn)
  if (seen !== wakeOn) {
    setSeen(wakeOn)
    setIdle(false)
  }

  useEffect(() => {
    let timer = window.setTimeout(() => setIdle(true), ms)
    const wake = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setIdle(true), ms)
      setIdle(false)
    }
    for (const type of WAKE_EVENTS) window.addEventListener(type, wake, { passive: true })
    return () => {
      window.clearTimeout(timer)
      for (const type of WAKE_EVENTS) window.removeEventListener(type, wake)
    }
  }, [ms, wakeOn])

  return idle
}
