import { Field } from '@/shared/ui/form/field'
import { WheelSelect } from '@/shared/ui/form/wheel-select'
import { useI18n } from '@/shared/i18n/I18nContext'
import { POWERTRAINS } from '@/features/vehicles/api/types'
import type { Powertrain } from '@/features/vehicles/api/types'

/** 동력 고르기. 등록·수정 공용. 바로 아래 유종과 같은 휠 */
export function PowertrainSelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: Powertrain
  onChange: (value: Powertrain) => void
}) {
  const { t } = useI18n()
  return (
    <Field label={t.vehicles.form.powertrain} htmlFor={id} hint={t.vehicles.form.powertrainHint}>
      <WheelSelect
        id={id}
        value={value}
        ariaLabel={t.vehicles.form.powertrain}
        options={POWERTRAINS.map((powertrain) => ({
          value: powertrain,
          label: t.vehicles.form.powertrains[powertrain],
        }))}
        onChange={onChange}
      />
    </Field>
  )
}
