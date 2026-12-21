import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { UnreadablePhotoError, resizePhoto } from '@/features/photos/components/resizePhoto'
import { MAX_PHOTO_BYTES } from '@/shared/lib/limits'

/** 캔버스 흉내. 그린 크기와 화질을 기록하고, 크기는 sizeFor 가 정함 */
function fakeCanvas(sizeFor: (width: number, quality: number) => number) {
  const draws: { width: number; height: number; quality: number }[] = []
  const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }
  const original = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    if (tag !== 'canvas') return original(tag)
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => context,
      toBlob(callback: (blob: Blob | null) => void, type: string, quality: number) {
        draws.push({ width: canvas.width, height: canvas.height, quality })
        expect(type).toBe('image/jpeg')
        callback(new Blob([new Uint8Array(sizeFor(canvas.width, quality))], { type }))
      },
    }
    return canvas as unknown as HTMLCanvasElement
  })
  return { draws, context }
}

function bitmapOf(width: number, height: number) {
  const bitmap = { width, height, close: vi.fn() }
  globalThis.createImageBitmap = vi.fn(async () => bitmap) as never
  return bitmap
}

describe('resizePhoto', () => {
  beforeEach(() => vi.restoreAllMocks())
  afterEach(() => vi.restoreAllMocks())

  it('작은 사진은 원래 크기·화질 0.85 로 한 번에, 흰 바탕을 먼저 칠한다', async () => {
    const bitmap = bitmapOf(800, 600)
    const { draws, context } = fakeCanvas(() => 1000)

    const blob = await resizePhoto(new Blob(['x']))

    expect(draws).toEqual([{ width: 800, height: 600, quality: 0.85 }])
    expect(blob.type).toBe('image/jpeg')
    expect(context.fillStyle).toBe('#ffffff')
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 800, 600)
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('긴 변을 2000px 로 맞춘다 — 세로 사진도', async () => {
    bitmapOf(3000, 4000)
    const { draws } = fakeCanvas(() => 1000)
    await resizePhoto(new Blob(['x']))
    expect(draws[0]).toMatchObject({ width: 1500, height: 2000 })
  })

  it('2MB 를 넘으면 화질부터 낮추고, 그래도 크면 크기를 줄인다', async () => {
    bitmapOf(2000, 1000)
    const { draws } = fakeCanvas((width, quality) => (width === 2000 ? MAX_PHOTO_BYTES + 1 : quality > 0.8 ? MAX_PHOTO_BYTES + 1 : 10))

    await resizePhoto(new Blob(['x']))

    expect(draws.map((d) => [d.width, d.quality])).toEqual([
      [2000, 0.85],
      [2000, 0.7],
      [2000, 0.55],
      [1400, 0.85],
      [1400, 0.7],
    ])
  })

  it('끝까지 줄여도 크면 읽을 수 없는 사진으로, 비트맵은 닫는다', async () => {
    const bitmap = bitmapOf(2000, 1000)
    const { draws } = fakeCanvas(() => MAX_PHOTO_BYTES + 1)

    await expect(resizePhoto(new Blob(['x']))).rejects.toBeInstanceOf(UnreadablePhotoError)
    expect(draws).toHaveLength(9)
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('브라우저가 열지 못한 파일(HEIC 등)은 읽을 수 없는 사진', async () => {
    globalThis.createImageBitmap = vi.fn(async () => {
      throw new DOMException('decode')
    }) as never
    await expect(resizePhoto(new Blob(['x']))).rejects.toBeInstanceOf(UnreadablePhotoError)
  })

  it('아주 작은 크기도 0px 이 되지 않는다', async () => {
    bitmapOf(1, 1)
    const { draws } = fakeCanvas(() => 10)
    await resizePhoto(new Blob(['x']))
    expect(draws[0]).toMatchObject({ width: 1, height: 1 })
  })
})

describe('resizePhoto — 캔버스를 못 쓰는 브라우저', () => {
  beforeEach(() => vi.restoreAllMocks())
  afterEach(() => vi.restoreAllMocks())

  function canvasWith(getContext: () => unknown, blob: Blob | null) {
    const original = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag !== 'canvas') return original(tag)
      return {
        width: 0,
        height: 0,
        getContext,
        toBlob: (callback: (value: Blob | null) => void) => callback(blob),
      } as unknown as HTMLCanvasElement
    })
  }

  it('2D 문맥이 없으면 읽을 수 없는 사진, 비트맵은 닫는다', async () => {
    const bitmap = bitmapOf(800, 600)
    canvasWith(() => null, null)
    await expect(resizePhoto(new Blob(['x']))).rejects.toBeInstanceOf(UnreadablePhotoError)
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('JPEG 로 굽지 못하면(toBlob 이 null) 읽을 수 없는 사진', async () => {
    bitmapOf(800, 600)
    canvasWith(() => ({ fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }), null)
    await expect(resizePhoto(new Blob(['x']))).rejects.toBeInstanceOf(UnreadablePhotoError)
  })
})
