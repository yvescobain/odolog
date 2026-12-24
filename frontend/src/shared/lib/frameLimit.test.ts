import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { limitedCancelFrame, limitedRequestFrame } from '@/shared/lib/frameLimit'

describe('frameLimit', () => {
  let queue: Map<number, FrameRequestCallback>
  let clock = 100_000
  beforeEach(() => {
    queue = new Map()
    let id = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      queue.set(++id, cb)
      return id
    })
    vi.stubGlobal('cancelAnimationFrame', (target: number) => queue.delete(target))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  /** 화면 주사율대로 1초 */
  function second(hz: number) {
    for (let i = 0; i < hz; i += 1) {
      clock += 1000 / hz
      const due = [...queue.values()]
      queue.clear()
      due.forEach((cb) => cb(clock))
    }
  }

  it.each([60, 120])('%i 번 그리는 화면에서도 초당 60번 안팎으로 그린다', (hz) => {
    let frames = 0
    const loop = () => {
      frames += 1
      limitedRequestFrame(loop)
    }
    limitedRequestFrame(loop)
    second(hz)
    expect(frames).toBeGreaterThanOrEqual(57)
    expect(frames).toBeLessThanOrEqual(62)
  })

  it('기다리는 동안 취소하면 그리지 않는다', () => {
    const draw = vi.fn()
    limitedRequestFrame(() => {})
    second(1)
    const id = limitedRequestFrame(draw)
    // 간격이 안 차 한 번 미뤄진 뒤에도
    clock += 1
    const due = [...queue.values()]
    queue.clear()
    due.forEach((cb) => cb(clock))
    limitedCancelFrame(id)
    second(10)
    expect(draw).not.toHaveBeenCalled()
  })
})
