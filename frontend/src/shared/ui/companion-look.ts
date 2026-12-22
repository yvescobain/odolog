import { createContext, useContext } from 'react'

import { PAINT_COLORS } from '@/shared/lib/paint'
import type { PaintColor } from '@/shared/lib/paint'

/** 고를 수 있는 모양(서버 CompanionShape). 순서가 고르는 칸의 순서. NONE 은 숨김 */
export const COMPANION_SHAPES = ['DROP', 'CIRCLE', 'PEBBLE', 'CLOUD', 'GHOST', 'CAT', 'DROID', 'STAR'] as const
export type CompanionShape = (typeof COMPANION_SHAPES)[number]

/** 색(서버 CompanionColor). AUTO 는 화면 모드를 따르는 무채색 */
export const COMPANION_COLORS = ['AUTO', ...PAINT_COLORS] as const
export type CompanionColor = (typeof COMPANION_COLORS)[number]

// 캔버스 그림이라 CSS 변수를 못 받음. 차 색 견본(--swatch-*)과 같은 값. companion-look.test.ts 가 index.css·iOS 와 대조
export const COMPANION_PAINT: Record<PaintColor, string> = {
  WHITE: '#f4f3ef',
  SILVER: '#b9bec5',
  GRAY: '#5a6068',
  BLACK: '#141518',
  RED: '#b01c2b',
  BLUE: '#1f4e9e',
  GREEN: '#1f5c47',
  YELLOW: '#e2a91b',
  ORANGE: '#d65a22',
  BROWN: '#6e452d',
}

export interface CompanionLook {
  shape: CompanionShape | 'NONE'
  color: CompanionColor
}

/** 서버 값 → 모양. 없거나 이 화면이 모르는 값이면 기본 */
export function companionLook(shape: string | undefined, color: string | undefined): CompanionLook {
  return {
    shape: shape === 'NONE' ? 'NONE' : (COMPANION_SHAPES.find((known) => known === shape) ?? 'DROP'),
    color: COMPANION_COLORS.find((known) => known === color) ?? 'AUTO',
  }
}

/** 로그인 전에 꾸며 본 캐릭터. 가입할 때 계정으로 옮기고 지움 */
const DRAFT_KEY = 'odolog-companion'

/** 저장소를 못 쓰는 환경이면 이 화면에서만 */
export function keepDraftLook(look: CompanionLook) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(look))
  } catch {
    // 꾸미기는 계속됨. 가입으로 이어지지 않을 뿐
  }
}

export function readDraftLook(): CompanionLook | null {
  try {
    const stored = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as Partial<CompanionLook> | null
    return stored === null ? null : companionLook(stored.shape, stored.color)
  } catch {
    return null
  }
}

export function clearDraftLook() {
  try {
    localStorage.removeItem(DRAFT_KEY)
  } catch {
    // 못 쓰는 환경이면 남은 것도 없음
  }
}

/** 계정에 저장된 모양. 기능들이 로그인 사용자를 몰라도 되게 app 이 넣어 줌 */
export const CompanionLookContext = createContext<CompanionLook>({ shape: 'DROP', color: 'AUTO' })

export function useCompanionLook() {
  return useContext(CompanionLookContext)
}
