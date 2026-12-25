import { Field } from '@/shared/ui/form/field'
import { WheelSelect } from '@/shared/ui/form/wheel-select'
import { useI18n } from '@/shared/i18n/I18nContext'
import { BODY_TYPES } from '@/features/vehicles/api/types'
import type { BodyType } from '@/features/vehicles/api/types'
import { guessBodyType } from '@/features/vehicles/bodyType'

const AUTO = 'AUTO'

/** 차 종류 고르기. 등록·수정 공용. 자동이면 적은 모델명으로 짐작한 종류를 괄호로 보여 줌 */
export function BodyTypeSelect({
  id,
  value,
  modelName,
  manufacturer,
  onChange,
}: {
  id: string
  /** 직접 고른 값. null 이면 자동 */
  value: BodyType | null
  modelName: string
  /** 푸조 308 처럼 숫자뿐인 모델명을 알아보는 데 씀 */
  manufacturer: string
  onChange: (value: BodyType | null) => void
}) {
  const { t } = useI18n()
  const guess = guessBodyType(modelName, manufacturer)
  return (
    <Field label={t.vehicles.form.bodyType} htmlFor={id} hint={t.vehicles.form.bodyTypeHint}>
      <WheelSelect<BodyType | typeof AUTO>
        id={id}
        value={value ?? AUTO}
        ariaLabel={t.vehicles.form.bodyType}
        options={[
          { value: AUTO, label: t.vehicles.form.bodyTypeAuto(guess === null ? null : t.vehicles.form.bodyTypes[guess]) },
          ...BODY_TYPES.map((bodyType) => ({ value: bodyType, label: t.vehicles.form.bodyTypes[bodyType] })),
        ]}
        onChange={(next) => onChange(next === AUTO ? null : next)}
      />
    </Field>
  )
}
