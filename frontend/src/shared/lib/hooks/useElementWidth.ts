import { useLayoutEffect, useRef, useState } from 'react'

/** 요소의 지금 폭(px). 첫 그림 전에 재므로 깜빡이지 않음. 잴 수 없으면 fallback */
export function useElementWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(fallback)

  useLayoutEffect(() => {
    const element = ref.current
    if (element === null) return
    const measure = () => setWidth(element.clientWidth || fallback)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [fallback])

  return { ref, width }
}
