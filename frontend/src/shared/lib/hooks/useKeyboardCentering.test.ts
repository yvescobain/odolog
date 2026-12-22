import { describe, expect, it } from 'vitest'

import { centeringDelta, opensKeyboard } from '@/shared/lib/hooks/useKeyboardCentering'

function input(type: string, disabled = false): HTMLInputElement {
  const element = document.createElement('input')
  element.type = type
  element.disabled = disabled
  return element
}

describe('키보드가 올라올 때의 자리', () => {
  it('헤더와 키보드 사이 가운데까지의 거리', () => {
    // 보이는 자리 80~480 의 가운데는 280
    expect(centeringDelta({ top: 600, height: 40 }, { top: 80, bottom: 480 })).toBe(340)
    expect(centeringDelta({ top: 100, height: 40 }, { top: 80, bottom: 480 })).toBe(-160)
    expect(centeringDelta({ top: 260, height: 40 }, { top: 80, bottom: 480 })).toBe(0)
  })

  it('보이는 자리보다 큰 칸은 위쪽을 맞춘다', () => {
    expect(centeringDelta({ top: 300, height: 500 }, { top: 80, bottom: 480 })).toBe(220)
  })

  it('글자를 치는 칸만. 체크박스·파일·고르기·잠긴 칸은 아님', () => {
    for (const type of ['text', 'email', 'password', 'number']) expect(opensKeyboard(input(type))).toBe(true)
    expect(opensKeyboard(document.createElement('textarea'))).toBe(true)
    for (const type of ['checkbox', 'radio', 'file', 'date']) expect(opensKeyboard(input(type))).toBe(false)
    expect(opensKeyboard(document.createElement('select'))).toBe(false)
    expect(opensKeyboard(input('text', true))).toBe(false)
    expect(opensKeyboard(null)).toBe(false)
  })
})
