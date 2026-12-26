import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router'

import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { Field } from '@/shared/ui/form/field'
import { Input } from '@/shared/ui/base/input'
import { FormActions, Page } from '@/shared/ui/layout/page'
import { Section } from '@/shared/ui/layout/section'
import { ErrorText } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { MAX_MANUFACTURER_LENGTH, MAX_MODEL_NAME_LENGTH, MAX_ODOMETER, MAX_PLATE_LENGTH } from '@/shared/lib/limits'
import { fromKm, toKm } from '@/shared/lib/units'
import { registerVehicle } from '@/features/vehicles/api/endpoints'
import { BodyTypeSelect } from '@/features/vehicles/components/BodyTypeSelect'
import { CarStage } from '@/features/vehicles/components/CarStage'
import { PaintPicker } from '@/features/vehicles/components/PaintPicker'
import { PowertrainSelect } from '@/features/vehicles/components/PowertrainSelect'
import { FuelTypeSelect } from '@/features/fuel/components/FuelTypeSelect'
import type { FuelType } from '@/features/fuel/api/types'
import type { BodyType, Powertrain } from '@/features/vehicles/api/types'
import { bodyTypeOf } from '@/features/vehicles/bodyType'
import { isCustomColor } from '@/shared/lib/paint'
import type { Paint } from '@/shared/lib/paint'

export function VehicleNewPage() {
  const navigate = useNavigate()
  const { t, f, unitSystem } = useI18n()

  const [plateNumber, setPlateNumber] = useState('')
  const [manufacturer, setManufacturer] = useState('')
  const [modelName, setModelName] = useState('')
  // 입력 중 빈 값 표현을 위해 문자열 보관
  const [modelYear, setModelYear] = useState('')
  // 화면 단위(km·mi) 문자열. 저장 직전 km 로
  const [odometer, setOdometer] = useState('')
  const [color, setColor] = useState<Paint | null>(null)
  const [powertrain, setPowertrain] = useState<Powertrain>('COMBUSTION')
  const [fuelType, setFuelType] = useState<FuelType | null>(null)
  // 직접 고른 차 종류. null 이면 모델명으로 짐작
  const [bodyType, setBodyType] = useState<BodyType | null>(null)
  const shownBodyType = bodyTypeOf(bodyType, modelName, manufacturer)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setPending(true)

    try {
      const vehicle = await registerVehicle({
        plateNumber,
        manufacturer,
        modelName,
        // 전송 직전 숫자 변환
        modelYear: Number(modelYear),
        odometer: toKm(unitSystem, Number(odometer)),
        color: isCustomColor(color) ? null : color,
        customColor: isCustomColor(color) ? color : null,
        powertrain,
        fuelType: powertrain === 'ELECTRIC' ? null : fuelType,
        bodyType,
      })
      navigate(`/vehicles/${vehicle.id}`, { replace: true })
    } catch (caught) {
      // 409 = 이미 등록된 번호판
      setError(errorMessage(caught, t, t.vehicles.form.failed))
    } finally {
      setPending(false)
    }
  }

  return (
    // back: 목록으로 이동. 입력을 버리는 취소와 별개
    <Page
      back={{ to: '/vehicles', label: t.vehicles.myVehicles }}
      eyebrow={t.eyebrows.garage}
      title={t.vehicles.form.title}
    >
      {/* 왼쪽 설명 / 오른쪽 폼 2단 */}
      <Section title={t.vehicles.form.sectionTitle} description={t.vehicles.form.sectionDescription}>
        <Card>
          <CardContent>
            <form className="flex max-w-lg flex-col gap-5" onSubmit={handleSubmit}>
              <Field label={t.vehicles.form.plateNumber} htmlFor="plateNumber">
                <Input
                  id="plateNumber"
                  required
                  maxLength={MAX_PLATE_LENGTH}
                  placeholder={t.vehicles.form.platePlaceholder}
                  value={plateNumber}
                  onChange={(event) => setPlateNumber(event.target.value)}
                />
              </Field>

              {/* 제조사·모델명 한 줄. 좁은 화면만 위아래 */}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t.vehicles.form.manufacturer} htmlFor="manufacturer">
                  <Input
                    id="manufacturer"
                    required
                    maxLength={MAX_MANUFACTURER_LENGTH}
                    placeholder={t.vehicles.form.manufacturerPlaceholder}
                    value={manufacturer}
                    onChange={(event) => setManufacturer(event.target.value)}
                  />
                </Field>

                <Field label={t.vehicles.form.modelName} htmlFor="modelName">
                  <Input
                    id="modelName"
                    required
                    maxLength={MAX_MODEL_NAME_LENGTH}
                    placeholder={t.vehicles.form.modelPlaceholder}
                    value={modelName}
                    onChange={(event) => setModelName(event.target.value)}
                  />
                </Field>
              </div>

              {/*
                모델명 바로 아래. 적거나 종류·색을 고르면 바뀌는 것이 보이게 셋을 붙여 둠
                차가 나타나도 아래 칸이 밀리지 않게 자리를 미리 잡음
              */}
              <div className="flex h-60 flex-col items-center justify-center gap-1">
                {shownBodyType === null ? (
                  <p className="max-w-xs text-center text-caption text-balance text-muted-foreground">
                    {modelName.trim() === '' ? t.vehicles.car.empty : t.vehicles.car.unknown}
                  </p>
                ) : (
                  <>
                    <CarStage bodyType={shownBodyType} color={color} className="min-h-0 w-full flex-1" />
                    <p className="text-caption text-muted-foreground">{t.vehicles.car.dragHint}</p>
                  </>
                )}
              </div>

              <BodyTypeSelect id="body-type" value={bodyType} modelName={modelName} manufacturer={manufacturer} onChange={setBodyType} />

              <PaintPicker name="new-vehicle-color" value={color} onChange={setColor} />

              {/* 연식·주행거리 한 줄. 좁은 화면만 위아래 */}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t.vehicles.form.modelYear} htmlFor="modelYear">
                  <Input
                    id="modelYear"
                    type="number"
                    required
                    min={1900}
                    max={2100}
                    placeholder="2023"
                    // tabular-nums: 입력 중 흔들림 방지
                    className="tabular-nums"
                    value={modelYear}
                    onChange={(event) => setModelYear(event.target.value)}
                  />
                </Field>

                {/* 타던 차는 지금 값에서 시작. 0 이면 첫 기록부터 판정이 어긋남 */}
                <Field
                  label={t.vehicles.form.odometer(f.distanceUnit)}
                  htmlFor="odometer"
                  hint={t.vehicles.form.odometerHint}
                >
                  <Input
                    id="odometer"
                    type="number"
                    required
                    min={0}
                    max={Math.floor(fromKm(unitSystem, MAX_ODOMETER))}
                    placeholder="45000"
                    className="tabular-nums"
                    value={odometer}
                    onChange={(event) => setOdometer(event.target.value)}
                  />
                </Field>
              </div>

              <PowertrainSelect id="powertrain" value={powertrain} onChange={setPowertrain} />

              {powertrain !== 'ELECTRIC' && (
                <FuelTypeSelect id="fuel-type" value={fuelType} hint={t.fuel.fuelTypeHint} onChange={setFuelType} />
              )}

              {error !== null && <ErrorText message={error} />}

              <FormActions>
                <Button type="submit" disabled={pending}>
                  {pending ? t.common.registering : t.common.register}
                </Button>
                {/* 목록으로. 주소를 직접 열었으면 뒤로가기가 앱 밖으로 나감 */}
                <Button type="button" variant="ghost" onClick={() => navigate('/vehicles')}>
                  {t.common.cancel}
                </Button>
              </FormActions>
            </form>
          </CardContent>
        </Card>
      </Section>
    </Page>
  )
}
