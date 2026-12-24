/**
 * 초당 그리는 횟수를 줄인 requestAnimationFrame. 캐릭터 라이브러리에 끼워 넣음(vite.config.ts)
 * 120Hz 화면에서 두 배로 그리는 것을 막음. 30번은 끊겨 보여 60번(2026-12-24 사용자 확인)
 */
export const FRAME_INTERVAL = 1000 / 60
/** 프레임 간격이 조금 모자라도 통과하게. 안 그러면 60Hz 화면에서 한 번 걸러 그려 30번이 됨 */
const SLACK = 4

const waiting = new Map<number, number>()
let nextId = 1
let lastFrame = 0

export function limitedRequestFrame(callback: FrameRequestCallback): number {
  const id = nextId++
  const tick = (now: number) => {
    if (now - lastFrame < FRAME_INTERVAL - SLACK) {
      waiting.set(id, window.requestAnimationFrame(tick))
      return
    }
    waiting.delete(id)
    lastFrame = now
    callback(now)
  }
  waiting.set(id, window.requestAnimationFrame(tick))
  return id
}

export function limitedCancelFrame(id: number) {
  const native = waiting.get(id)
  if (native === undefined) return
  waiting.delete(id)
  window.cancelAnimationFrame(native)
}
