/**
 * 초당 그리는 횟수를 줄인 requestAnimationFrame. 캐릭터 라이브러리에 끼워 넣음(vite.config.ts)
 * 그대로 두면 화면 주사율(60~120)만큼 그려 노트북이 뜨거워짐. 눈에는 초당 30번이면 충분
 */
export const FRAME_INTERVAL = 1000 / 30
/** 60Hz 의 프레임 간격(16.67ms) 두 번이 조금 모자라도 통과하게 */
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
