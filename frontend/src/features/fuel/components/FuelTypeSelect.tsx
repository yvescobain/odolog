import { Field } from '@/shared/ui/form/field'
import { WheelSelect } from '@/shared/ui/form/wheel-select'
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
      <WheelSelect<FuelType | ''>
        id={id}
        value={value ?? ''}
        ariaLabel={t.fuel.fuelType}
        options={[
          { value: '', label: t.fuel.fuelTypeNone },
          ...FUEL_TYPES.map((type) => ({ value: type, label: t.fuel.fuelTypes[type] })),
        ]}
        onChange={(next) => onChange(next === '' ? null : next)}
      />
    </Field>
  )
}
