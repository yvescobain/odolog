import { useCallback, useRef } from 'react'

/**
 * 새 기록에 붙이는 번호. 답을 못 받아 다시 눌러도 서버가 같은 기록으로 알아봄
 * 내용이 같을 때만 같은 번호. 고친 뒤 다시 누르면 새 기록이라 새 번호(같으면 고친 내용이 버려짐)
 */
export function useSaveKeys() {
  const keys = useRef(new Map<string, string>())

  const keyFor = useCallback((request: unknown) => {
    const content = JSON.stringify(request)
    const known = keys.current.get(content)
    // https·localhost 밖에서는 randomUUID 가 없음. 그때는 번호 없이
    const key = known ?? globalThis.crypto?.randomUUID?.()
    if (key !== undefined) keys.current.set(content, key)
    return key
  }, [])

  /** 저장된 뒤. 같은 내용을 일부러 한 번 더 적으면 새 기록이어야 함 */
  const saved = useCallback((request: unknown) => {
    keys.current.delete(JSON.stringify(request))
  }, [])

  return { keyFor, saved }
}
