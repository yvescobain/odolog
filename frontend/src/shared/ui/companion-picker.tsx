import type { ReactNode } from 'react'
import { EyeOff } from 'lucide-react'

import { useI18n } from '@/shared/i18n/I18nContext'
import { Companion } from '@/shared/ui/companion'
import { COMPANION_COLORS, COMPANION_SHAPES } from '@/shared/ui/companion-look'
import type { CompanionLook } from '@/shared/ui/companion-look'
import { PaintChip } from '@/shared/ui/paint-chip'

/** 모양·색 고르기. 내 정보와 소개 화면이 함께 씀 */
export function CompanionPicker({
  look,
  onChange,
  hideable = false,
}: {
  look: CompanionLook
  onChange: (look: CompanionLook) => void
  /** 숨기기도 고를 수 있는지. 소개 화면은 아님 */
  hideable?: boolean
}) {
  const { t } = useI18n()
  const words = t.profile.companion
  const shapes = hideable ? [...COMPANION_SHAPES, 'NONE' as const] : COMPANION_SHAPES

  return (
    <>
      <Choices legend={words.shape}>
        {shapes.map((shape) => (
          <Choice
            key={shape}
            name="companion-shape"
            label={words.shapes[shape]}
            checked={look.shape === shape}
            onSelect={() => onChange({ ...look, shape })}
          >
            {shape === 'NONE' ? (
              <EyeOff className="size-5 text-muted-foreground" aria-hidden="true" />
            ) : (
              <Companion mood="awake" size={36} look={{ shape, color: look.color }} still />
            )}
          </Choice>
        ))}
      </Choices>

      {/* 숨기면 색은 뜻이 없음. 고른 색은 다시 보일 때를 위해 그대로 */}
      {look.shape !== 'NONE' && (
        <Choices legend={words.color}>
          {COMPANION_COLORS.map((color) => (
            <Choice
              key={color}
              name="companion-color"
              label={color === 'AUTO' ? words.auto : t.vehicles.form.colors[color]}
              checked={look.color === color}
              onSelect={() => onChange({ ...look, color })}
            >
              {color === 'AUTO' ? (
                // 화면 모드를 따른다는 뜻의 반반. 배경 그라데이션이면 테두리 밑에서 되풀이되어 양 끝에 반대색 줄이 비침
                <svg viewBox="0 0 32 32" className="size-8 text-strong" aria-hidden="true">
                  {/* 원에서 오른쪽 반을 파낸 한 도형. 색이 반투명이라 둘을 겹치면 그 자리만 진함 */}
                  <path fillRule="evenodd" fill="currentColor" d="M16 0a16 16 0 1 0 0 32a16 16 0 0 0 0-32zM16 1.5a14.5 14.5 0 0 1 0 29z" />
                </svg>
              ) : (
                <PaintChip color={color} className="size-8" />
              )}
            </Choice>
          ))}
        </Choices>
      )}
    </>
  )
}

function Choices({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-caption leading-none font-medium text-muted-foreground">{legend}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

/** 진짜 라디오. 고른 것은 색이 아니라 바깥 고리로(PaintPicker 와 같은 모양) */
function Choice({
  name,
  label,
  checked,
  onSelect,
  children,
}: {
  name: string
  label: string
  checked: boolean
  onSelect: () => void
  children: ReactNode
}) {
  return (
    <label className="press cursor-pointer" title={label}>
      <input type="radio" name={name} className="peer sr-only" checked={checked} onChange={onSelect} aria-label={label} />
      <span className="flex size-12 items-center justify-center rounded-full border-2 border-transparent transition-colors duration-200 ease-apple peer-checked:border-strong peer-focus-visible:ring-3 peer-focus-visible:ring-ring">
        {children}
      </span>
    </label>
  )
}
