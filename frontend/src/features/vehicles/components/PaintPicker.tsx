import { useState } from 'react'

import { Ban, Pipette } from 'lucide-react'

import { useI18n } from '@/shared/i18n/I18nContext'
import { PAINT_COLORS, isCustomColor, paintHex } from '@/shared/lib/paint'
import type { CustomColor, Paint, PaintColor } from '@/shared/lib/paint'
import { cn } from '@/shared/ui/cn'
import { PaintChip } from '@/shared/ui/paint-chip'
import { paintName } from '@/features/vehicles/paintName'

/**
 * 차 색 고르기. 선택 안 함 + 견본 원 열 개 + 색상판
 * 색상판만 빼고 진짜 라디오 버튼이라 화살표 키로 옮기고 화면 낭독기가 "n개 중 n번째" 로 읽음
 * 고른 것은 색이 아니라 바깥 고리로(DESIGN 3)
 */
export function PaintPicker({
  name,
  value,
  onChange,
}: {
  /** 라디오 묶음 이름. 한 화면에 폼이 둘이어도 섞이지 않게 */
  name: string
  value: Paint | null
  onChange: (value: Paint | null) => void
}) {
  const { t } = useI18n()
  const options: (PaintColor | null)[] = [null, ...PAINT_COLORS]
  // 다른 색을 골라 봐도 직접 고른 색을 잃지 않게
  const [lastCustom, setLastCustom] = useState<CustomColor | null>(null)
  const customSelected = isCustomColor(value)
  const custom = customSelected ? value : lastCustom

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-caption leading-none font-medium tracking-[-0.005em] text-muted-foreground">
        {t.vehicles.form.color}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const label = paintName(t, option)
          return (
            <label key={option ?? 'none'} className="press cursor-pointer" title={label}>
              <input
                type="radio"
                name={name}
                className="peer sr-only"
                checked={value === option}
                onChange={() => {
                  if (customSelected) setLastCustom(value)
                  onChange(option)
                }}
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
        <label className="press relative cursor-pointer" title={t.vehicles.form.colorPick}>
          <span
            className={cn(
              'flex size-11 items-center justify-center rounded-full border-2 transition-colors duration-200 ease-apple has-focus-visible:ring-3 has-focus-visible:ring-ring',
              customSelected ? 'border-strong' : 'border-transparent',
            )}
          >
            {custom === null ? (
              <span className="flex size-8 items-center justify-center rounded-full border border-border bg-sunken">
                <Pipette className="size-4 text-faint" aria-hidden="true" />
              </span>
            ) : (
              <PaintChip color={custom} className="size-8" />
            )}
            {/* 브라우저의 색상판. 투명하게 덮어 색상판이 이 자리에서 열리게 */}
            <input
              type="color"
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              aria-label={t.vehicles.form.colorPick}
              value={paintHex(custom ?? value ?? 'SILVER').toLowerCase()}
              // 같은 색을 다시 고르면 change 가 오지 않아 누를 때 되돌림
              onClick={() => {
                if (!customSelected && custom !== null) onChange(custom)
              }}
              onChange={(event) => {
                // 서버와 같은 대문자
                const picked = event.target.value.toUpperCase() as CustomColor
                setLastCustom(picked)
                onChange(picked)
              }}
            />
          </span>
        </label>
      </div>
      <p className="text-caption text-muted-foreground">
        <span className="text-strong">
          {paintName(t, value)}
          {customSelected && ` ${value}`}
        </span>
        {' · '}
        {t.vehicles.form.colorHint}
      </p>
    </fieldset>
  )
}
