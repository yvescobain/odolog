import { Suspense, lazy } from 'react'
import type { ComponentType } from 'react'
import type { BotAvatarProps } from 'bot-avatars'

import { useTheme } from '@/shared/theme/ThemeContext'
import { useIdle } from '@/shared/lib/hooks/useIdle'
import { cn } from '@/shared/ui/cn'
import { COMPANION_PAINT, useCompanionLook } from '@/shared/ui/companion-look'
import type { CompanionLook } from '@/shared/ui/companion-look'

/** 자는 중 · 깨어 두리번거림 · 신나서 뜀 */
export type CompanionMood = 'asleep' | 'awake' | 'happy'

const STATE = { asleep: 'sleeping', awake: 'default', happy: 'working' } as const

// 캔버스 그림이라 CSS 변수를 못 받아 값이 여기 있음
// AUTO 는 배경의 반대색(primary)과 같은 뜻의 무채색, 눈은 다시 그 반대
const AUTO = {
  light: { color: '#2c2c30', ink: '#f4f4f6' },
  dark: { color: '#e4e4e8', ink: '#17171a' },
}
const TYPE = { DROP: 'drop', CIRCLE: 'circle', PEBBLE: 'pebble', CLOUD: 'cloud', GHOST: 'ghost', CAT: 'cat', DROID: 'droid', STAR: 'star' } as const

/** 이보다 크면 작게 그려 늘림. 매끈한 입체라 차이가 안 보이고 그리는 넓이는 절반쯤 */
const LARGE = 150
const LARGE_SCALE = 0.75

/** 손을 뗀 뒤 이만큼 움직이고 쉼(ms) */
const REST_AFTER = 8000

// 첫 화면과 함께 받지 않음. 못 받아도 캐릭터만 빠지고 화면은 그대로
const BotAvatar = lazy<ComponentType<BotAvatarProps>>(() =>
  import('bot-avatars').then(
    (m) => ({ default: m.BotAvatar }),
    () => ({ default: () => null }),
  ),
)

/**
 * 캐릭터. 상태를 말하는 자리에만(DESIGN 8-2). 숨기기로 했으면 그리지 않음
 * 뜻은 옆 글자가 말하므로 낭독기에는 숨김. 받는 동안에도 자리를 잡아 둠
 */
export function Companion({
  mood,
  size = 72,
  look: given,
  still = false,
  className,
}: {
  mood: CompanionMood
  size?: number
  /** 저장 전 미리보기. 생략하면 계정에 저장된 모양 */
  look?: CompanionLook
  /** 움직이지 않는 그림(고르는 칸) */
  still?: boolean
  className?: string
}) {
  const { resolved } = useTheme()
  const saved = useCompanionLook()
  const look = given ?? saved
  const idle = useIdle(REST_AFTER, `${mood} ${look.shape} ${look.color}`)
  if (look.shape === 'NONE') return null
  const paint = look.color === 'AUTO' ? { ...AUTO[resolved], saturation: 0.5 } : { color: COMPANION_PAINT[look.color], saturation: 1 }
  const scale = size > LARGE ? LARGE_SCALE : 1

  return (
    <div aria-hidden="true" className={cn('shrink-0', className)} style={{ width: size, height: size }}>
      <div
        className="origin-top-left"
        style={{ width: size * scale, height: size * scale, transform: scale === 1 ? undefined : `scale(${1 / scale})` }}
      >
        <Suspense fallback={null}>
          <BotAvatar
            type={TYPE[look.shape]}
            shading="plastic"
            face="mouth"
            state={STATE[mood]}
            size={size * scale}
            theme={resolved}
            // 저절로 뛰지 않음. 뛰는 것은 기뻐할 때와 눌렀을 때만
            jumpEvery={0}
            // 아무도 안 만지면 그 자세로 쉼. 멈춘 동안은 GPU 를 쓰지 않음
            paused={still || idle}
            interactive={!still}
            {...paint}
          />
        </Suspense>
      </div>
    </div>
  )
}
