import { useSyncExternalStore } from 'react'

/**
 * 미디어 쿼리가 맞는지. 창 폭이 바뀌면 다시 그림
 * CSS 로 숨기면 둘 다 그려져 입력칸 id 가 겹치는 카드에만 씀. matchMedia 가 없으면 false
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
  )
}
