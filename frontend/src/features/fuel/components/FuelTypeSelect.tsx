import { Field } from '@/shared/ui/form/field'
import { NativeSelect } from '@/shared/ui/form/native-select'
import { useI18n } from '@/shared/i18n/I18nContext'
import { FUEL_TYPES } from '@/features/fuel/api/types'
import type { FuelType } from '@/features/fuel/api/types'

/** 유종 고르기. 주유 폼과 차량 등록·수정 공용. null 은 모름 */
export function FuelTypeSelect({
  id,
  value,
  hint,
  onChange,
}: {
  id: string
  value: FuelType | null
  hint?: string
  onChange: (value: FuelType | null) => void
}) {
  const { t } = useI18n()
  return (
    <Field label={t.fuel.fuelType} htmlFor={id} hint={hint}>
      <NativeSelect id={id} value={value ?? ''} onChange={(next) => onChange(next === '' ? null : (next as FuelType))}>
        <option value="">{t.fuel.fuelTypeNone}</option>
        {FUEL_TYPES.map((type) => (
          <option key={type} value={type}>
            {t.fuel.fuelTypes[type]}
          </option>
        ))}
      </NativeSelect>
    </Field>
  )
}
