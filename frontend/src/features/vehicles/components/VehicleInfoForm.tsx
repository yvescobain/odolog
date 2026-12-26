import { useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

import { Button } from '@/shared/ui/base/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { Field } from '@/shared/ui/form/field'
import { Input } from '@/shared/ui/base/input'
import { FormActions } from '@/shared/ui/layout/page'
import { ErrorText } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { useFocusReturn } from '@/shared/lib/hooks/useFocusReturn'
import { updateVehicle } from '@/features/vehicles/api/endpoints'
import type {
  VehicleResponse,
  VehicleUpdateRequest,
} from '@/features/vehicles/api/types'
import { MAX_MANUFACTURER_LENGTH, MAX_MODEL_NAME_LENGTH, MAX_PLATE_LENGTH } from '@/shared/lib/limits'
import { isCustomColor, paintOf } from '@/shared/lib/paint'
import type { Paint } from '@/shared/lib/paint'
import { PaintChip } from '@/shared/ui/paint-chip'
import { BodyTypeSelect } from '@/features/vehicles/components/BodyTypeSelect'
import { PaintPicker } from '@/features/vehicles/components/PaintPicker'
import { PowertrainSelect } from '@/features/vehicles/components/PowertrainSelect'
import { FuelTypeSelect } from '@/features/fuel/components/FuelTypeSelect'
import type { FuelType } from '@/features/fuel/api/types'
import type { BodyType, Powertrain } from '@/features/vehicles/api/types'
import { guessBodyType, isBodyType } from '@/features/vehicles/bodyType'
import { paintName } from '@/features/vehicles/paintName'

/**
 * 차량 정보(번호판·제조사·모델·연식) 수정. 주행거리 제외
 * 닫힌 동안에는 값 4개 표시
 */
export function VehicleInfoForm({
  vehicle,
  onUpdated,
}: {
  vehicle: VehicleResponse
  onUpdated: (vehicle: VehicleResponse) => void
}) {
  const { t } = useI18n()
  const guess = guessBodyType(vehicle.modelName, vehicle.manufacturer)
  const paint = paintOf(vehicle)
  const [open, setOpen] = useState(false)
  // 닫으면 포커스를 다시 생긴 수정 버튼으로. 폼과 함께 사라져 body 로 떨어지지 않게
  const editButtonRef = useRef<HTMLButtonElement>(null)
  useFocusReturn(open, null, editButtonRef)

  return (
    <Card size="sm">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{t.vehicles.info.title}</CardTitle>
        {!open && (
          <Button ref={editButtonRef} size="sm" variant="secondary" onClick={() => setOpen(true)}>
            {t.common.edit}
          </Button>
        )}
      </CardHeader>

      <CardContent>
        {open ? (
          // 펼침 연출(안쪽 0.12s 지연). 닫을 때는 없음
          <div className="form-open">
            <div>
              <EditForm
                vehicle={vehicle}
                onUpdated={(updated) => {
                  onUpdated(updated)
                  setOpen(false)
                }}
                onCancel={() => setOpen(false)}
              />
            </div>
          </div>
        ) : (
          <dl className="flex flex-col gap-3">
            <InfoRow label={t.vehicles.form.plate} value={vehicle.plateNumber} />
            <InfoRow label={t.vehicles.form.manufacturer} value={vehicle.manufacturer} />
            <InfoRow label={t.vehicles.form.model} value={vehicle.modelName} />
            <InfoRow
              label={t.vehicles.form.modelYear}
              value={vehicle.modelYear === null ? t.vehicles.info.unknown : t.vehicles.info.year(vehicle.modelYear)}
            />
            <InfoRow
              label={t.vehicles.form.bodyType}
              value={
                isBodyType(vehicle.bodyType)
                  ? t.vehicles.form.bodyTypes[vehicle.bodyType]
                  : t.vehicles.form.bodyTypeAuto(guess === null ? null : t.vehicles.form.bodyTypes[guess])
              }
            />
            <InfoRow label={t.vehicles.form.powertrain} value={t.vehicles.form.powertrains[vehicle.powertrain]} />
            {vehicle.powertrain !== 'ELECTRIC' && (
              <InfoRow
                label={t.fuel.fuelType}
                value={vehicle.fuelType === null ? t.fuel.fuelTypeNone : t.fuel.fuelTypes[vehicle.fuelType]}
              />
            )}
            <InfoRow
              label={t.vehicles.form.color}
              mark={paint !== null && <PaintChip color={paint} className="mr-2 size-3.5 align-[-0.15em]" />}
              value={paintName(t, paint)}
            />
          </dl>
        )}
      </CardContent>
    </Card>
  )
}

function InfoRow({ label, value, mark }: { label: string; value: string; mark?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      {/* shrink-0: 긴 값에 라벨이 눌려 세로로 쪼개지지 않게 */}
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      {/* min-w-0 + break-words: 긴 모델명·동력 설명은 줄여 숨기지 않고 줄바꿈 */}
      <dd className="min-w-0 text-right break-words text-strong">
        {mark}
        {value}
      </dd>
    </div>
  )
}

function EditForm({
  vehicle,
  onUpdated,
  onCancel,
}: {
  vehicle: VehicleResponse
  onUpdated: (vehicle: VehicleResponse) => void
  onCancel: () => void
}) {
  const { t } = useI18n()
  // 입력 중 빈 값 표현을 위해 문자열 보관
  const [plateNumber, setPlateNumber] = useState(vehicle.plateNumber)
  const [manufacturer, setManufacturer] = useState(vehicle.manufacturer)
  const [modelName, setModelName] = useState(vehicle.modelName)
  const [modelYear, setModelYear] = useState(
    vehicle.modelYear === null ? '' : String(vehicle.modelYear),
  )
  // 이 화면이 모르는 색(새 서버의 새 값)은 고른 것 없음으로 보이되, 손대지 않으면 보내지 않음
  const originalColor = paintOf(vehicle)
  const [color, setColor] = useState<Paint | null>(originalColor)
  const originalBodyType: BodyType | null = isBodyType(vehicle.bodyType) ? vehicle.bodyType : null
  const [bodyType, setBodyType] = useState<BodyType | null>(originalBodyType)
  const [powertrain, setPowertrain] = useState<Powertrain>(vehicle.powertrain)
  const [fuelType, setFuelType] = useState<FuelType | null>(vehicle.fuelType)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    // 바뀐 필드만
    const request: VehicleUpdateRequest = {}
    if (plateNumber !== vehicle.plateNumber) request.plateNumber = plateNumber
    if (manufacturer !== vehicle.manufacturer) request.manufacturer = manufacturer
    if (modelName !== vehicle.modelName) request.modelName = modelName
    if (modelYear !== '' && Number(modelYear) !== vehicle.modelYear) {
      request.modelYear = Number(modelYear)
    }
    if (color !== originalColor) {
      if (color === null) request.clearColor = true
      else if (isCustomColor(color)) request.customColor = color
      else request.color = color
    }
    if (bodyType !== originalBodyType) {
      if (bodyType === null) request.clearBodyType = true
      else request.bodyType = bodyType
    }
    if (powertrain !== vehicle.powertrain) request.powertrain = powertrain
    // 전기차에는 유종이 없음. 동력을 전기로 바꾸면 서버가 비움
    if (powertrain !== 'ELECTRIC' && fuelType !== vehicle.fuelType) {
      if (fuelType === null) request.clearFuelType = true
      else request.fuelType = fuelType
    }

    // 변경 없으면 요청 생략
    if (Object.keys(request).length === 0) {
      onCancel()
      return
    }

    setPending(true)

    try {
      onUpdated(await updateVehicle(vehicle.id, request))
    } catch (caught) {
      // 409 = 이미 등록한 번호판
      setError(errorMessage(caught, t, t.vehicles.info.failed))
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
      <Field label={t.vehicles.form.plate} htmlFor="edit-plate-number">
        <Input
          id="edit-plate-number"
          // 번호판에 첫 포커스
          autoFocus
          required
          maxLength={MAX_PLATE_LENGTH}
          value={plateNumber}
          onChange={(event) => setPlateNumber(event.target.value)}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.vehicles.form.manufacturer} htmlFor="edit-manufacturer">
          <Input
            id="edit-manufacturer"
            required
            maxLength={MAX_MANUFACTURER_LENGTH}
            value={manufacturer}
            onChange={(event) => setManufacturer(event.target.value)}
          />
        </Field>

        <Field label={t.vehicles.form.model} htmlFor="edit-model-name">
          <Input
            id="edit-model-name"
            required
            maxLength={MAX_MODEL_NAME_LENGTH}
            value={modelName}
            onChange={(event) => setModelName(event.target.value)}
          />
        </Field>
      </div>

      {/* required 없음. 연식 없는 예전 데이터도 다른 칸 수정 가능, 비우면 미전송 */}
      <Field label={t.vehicles.form.modelYear} htmlFor="edit-model-year" hint={t.vehicles.info.yearHint}>
        <Input
          id="edit-model-year"
          type="number"
          min={1900}
          max={2100}
          className="tabular-nums"
          value={modelYear}
          onChange={(event) => setModelYear(event.target.value)}
        />
      </Field>

      <BodyTypeSelect
        id="edit-body-type"
        value={bodyType}
        modelName={modelName}
        manufacturer={manufacturer}
        onChange={setBodyType}
      />

      <PowertrainSelect id="edit-powertrain" value={powertrain} onChange={setPowertrain} />

      {powertrain !== 'ELECTRIC' && (
        <FuelTypeSelect id="edit-fuel-type" value={fuelType} hint={t.fuel.fuelTypeHint} onChange={setFuelType} />
      )}

      <PaintPicker name="edit-vehicle-color" value={color} onChange={setColor} />

      {error !== null && <ErrorText message={error} />}

      <FormActions>
        <Button type="submit" disabled={pending}>
          {pending ? t.common.saving : t.common.save}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t.common.cancel}
        </Button>
      </FormActions>
    </form>
  )
}
