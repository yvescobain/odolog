import { Ban } from 'lucide-react'

import { useI18n } from '@/shared/i18n/I18nContext'
import { PAINT_COLORS } from '@/shared/lib/paint'
import type { PaintColor } from '@/shared/lib/paint'
import { PaintChip } from '@/shared/ui/paint-chip'
import { PaintPreview } from '@/shared/ui/paint-glow'

/**
 * 차 색 고르기. 견본 원 열 개 + 선택 안 함
 * 진짜 라디오 버튼이라 화살표 키로 옮기고 화면 낭독기가 "n개 중 n번째" 로 읽음
 * 고른 것은 색이 아니라 바깥 고리로(DESIGN 3)
 */
export function PaintPicker({
  name,
  value,
  onChange,
}: {
  /** 라디오 묶음 이름. 한 화면에 폼이 둘이어도 섞이지 않게 */
  name: string
  value: PaintColor | null
  onChange: (value: PaintColor | null) => void
}) {
  const { t } = useI18n()
  const options: (PaintColor | null)[] = [null, ...PAINT_COLORS]

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-caption leading-none font-medium tracking-[-0.005em] text-muted-foreground">
        {t.vehicles.form.color}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const label = option === null ? t.vehicles.form.colorNone : t.vehicles.form.colors[option]
          return (
            <label key={option ?? 'none'} className="press cursor-pointer" title={label}>
              <input
                type="radio"
                name={name}
                className="peer sr-only"
                checked={value === option}
                onChange={() => onChange(option)}
                aria-label={label}
              />
              {/* 바깥 고리 자리. 고르면 strong 테두리, 키보드 포커스면 ring */}
              <span className="flex size-11 items-center justify-center rounded-full border-2 border-transparent transition-colors duration-200 ease-apple peer-checked:border-strong peer-focus-visible:ring-3 peer-focus-visible:ring-ring">
                {option === null ? (
                  <span className="flex size-8 items-center justify-center rounded-full border border-border bg-sunken">
                    <Ban className="size-4 text-faint" aria-hidden="true" />
                  </span>
                ) : (
                  <PaintChip color={option} className="size-8" />
                )}
              </span>
            </label>
          )
        })}
      </div>
      {/* 저장하면 차량 화면이 어떻게 보일지. 같은 빛을 줄여 그림 */}
      <div className="relative isolate flex h-32 flex-col justify-end gap-1 overflow-hidden rounded-xl border border-border bg-background p-4">
        <PaintPreview color={value} />
        <p className="relative text-section text-strong">
          {value === null ? t.vehicles.form.colorNone : t.vehicles.form.colors[value]}
        </p>
        <p className="relative text-caption text-muted-foreground">{t.vehicles.form.colorHint}</p>
      </div>
    </fieldset>
  )
}
