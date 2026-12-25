import { useState } from 'react'
import type { FormEvent } from 'react'

import { Button } from '@/shared/ui/base/button'
import { Field } from '@/shared/ui/form/field'
import { NativeSelect } from '@/shared/ui/form/native-select'
import { Input } from '@/shared/ui/base/input'
import { DateInput } from '@/shared/ui/form/date-input'
import { Textarea } from '@/shared/ui/base/textarea'
import { FormActions } from '@/shared/ui/layout/page'
import { ErrorText } from '@/shared/ui/state'
import { useSaveKeys } from '@/shared/lib/hooks/useSaveKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { todayString } from '@/shared/lib/format'
import { MAX_KWH, MAX_LITERS, MAX_MEMO_LENGTH, MAX_ODOMETER } from '@/shared/lib/limits'
import { fractionDigits, fromMinor, inputStep, maxMajor, toMinor } from '@/shared/lib/money'
import { looksBigJump, looksPast } from '@/shared/lib/odometer'
import { fromKm, fromLiters, toKm, toLiters } from '@/shared/lib/units'
import { registerFuelRecord, updateFuelRecord } from '@/features/fuel/api/endpoints'
import { ENERGIES } from '@/features/fuel/api/types'
import type { Energy, FuelRecordResponse, FuelType, VehiclePowertrain } from '@/features/fuel/api/types'
import { editCell, startCells } from '@/features/fuel/components/priceCells'
import type { PriceCell } from '@/features/fuel/components/priceCells'
import { FuelTypeSelect } from '@/features/fuel/components/FuelTypeSelect'
import { RecordPhotos } from '@/features/photos/components/RecordPhotos'

/** 등록·수정 겸용. record 가 null 이면 등록. 주유·충전 공용(양의 칸과 문구만 다름) */
export function FuelForm({
  vehicleId,
  powertrain,
  defaultFuelType = null,
  currency: vehicleCurrency,
  record,
  defaultOdometer,
  onSaved,
  onCancel,
}: {
  vehicleId: string
  /** 차량 동력. 플러그인만 새 기록에서 주유·충전을 고름 */
  powertrain: VehiclePowertrain
  /** 차량의 유종. 새 기록이 여기서 시작 */
  defaultFuelType?: FuelType | null
  /** 새 기록 금액의 통화(차 주인의 설정). 없으면 내 통화 */
  currency?: string
  record: FuelRecordResponse | null
  /** 차량의 현재 주행거리(km) */
  defaultOdometer: number
  onSaved: () => void
  onCancel: () => void
}) {
  const { t, f, unitSystem, timeZone, currency: userCurrency } = useI18n()
  const dialog = useDialog()
  const { keyFor, saved } = useSaveKeys()

  // 판정 기준(km). 열어 둔 사이 차량 값이 바뀌면 아래에서 칸과 함께 따라감
  const [baseOdometer, setBaseOdometer] = useState(defaultOdometer)
  // 에너지는 만든 뒤 바뀌지 않음. 새 기록은 동력의 기본(전기차는 충전)
  const [energy, setEnergy] = useState<Energy>(record?.energy ?? (powertrain === 'ELECTRIC' ? 'ELECTRIC' : 'FUEL'))
  const electric = energy === 'ELECTRIC'
  // 갤런은 소수 셋째 자리까지(미국 주유기·영수증 표기). 리터·kWh 는 저장 정밀도와 같은 둘째 자리
  // 저장은 0.01L 라 셋째 자리 갤런은 다시 열면 0.001 어긋날 수 있음. 손대지 않은 칸은 저장값 그대로라 값은 안 바뀜
  const volumeDecimals = !electric && f.volumeUnit === 'gal' ? 3 : 2
  const amountUnit = electric ? 'kWh' : f.volumeUnit
  const volumeScale = 10 ** volumeDecimals

  // 금액이 있는 기록은 그 통화, 금액이 비어 있던 기록·등록은 지금 사용자 통화. 서버도 같은 규칙
  const currency = record != null && record.totalCost !== null ? record.currency : (vehicleCurrency ?? userCurrency)

  // 입력칸은 화면 단위(마일·갤런·달러). 처음 값 문자열을 기억해 손대지 않은 칸은 저장값 그대로
  const [initialOdometerKm, setInitialOdometerKm] = useState(record?.odometer ?? defaultOdometer)
  const [initial, setInitial] = useState(() => ({
    odometer: String(Math.round(fromKm(unitSystem, initialOdometerKm))),
    volume:
      record === null
        ? ''
        : record.energy === 'ELECTRIC'
          ? record.kwh === null
            ? ''
            : String(record.kwh)
          : record.liters === null
            ? ''
            : String(Math.round(fromLiters(unitSystem, record.liters) * volumeScale) / volumeScale),
    cost: record?.totalCost == null ? '' : String(fromMinor(record.totalCost, currency)),
  }))

  const [fueledAt, setFueledAt] = useState(record?.fueledAt ?? todayString(timeZone))
  const [odometer, setOdometer] = useState(initial.odometer)
  // 양·금액·단가. 둘을 적으면 나머지 한 칸을 계산. 단가는 보내지 않음
  const costDigits = fractionDigits(currency)
  const cellDigits = {
    volume: volumeDecimals,
    cost: costDigits,
    // 충전 단가는 원화도 소수(324.4원), 달러는 센트보다 한 자리 더(3.459)
    price: costDigits > 0 || electric ? costDigits + 1 : 0,
  }
  const [cells, setCells] = useState(() => startCells(initial.volume, initial.cost, cellDigits))
  const { volume, cost: totalCost, price } = cells
  const edit = (cell: PriceCell, text: string) => setCells((current) => editCell(current, cell, text, cellDigits))
  const [memo, setMemo] = useState(record?.memo ?? '')
  // 대부분은 가득. 덜 채웠을 때만 끔
  const [fullTank, setFullTank] = useState(record?.fullTank ?? true)
  const [fuelType, setFuelType] = useState<FuelType | null>(record === null ? defaultFuelType : record.fuelType)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  // 다른 카드가 차량 주행거리를 바꾸면 판정 기준을 새 값으로. 등록의 손대지 않은 칸도 같이 바꿔 보이는 값 = 보내는 값
  if (defaultOdometer !== baseOdometer) {
    setBaseOdometer(defaultOdometer)
    if (record === null) {
      const next = String(Math.round(fromKm(unitSystem, defaultOdometer)))
      setInitialOdometerKm(defaultOdometer)
      setInitial({ ...initial, odometer: next })
      if (odometer === initial.odometer) setOdometer(next)
    }
  }

  // 저장 단위(km·L·최소 단위)로 바꾼 값. 빈 칸은 null(Number('') 는 0)
  const odometerKm = odometer === initial.odometer ? initialOdometerKm : toKm(unitSystem, Number(odometer))
  // 양(주유 L, 충전 kWh). kWh 는 단위 체계와 무관해 소수 둘째 자리로만
  const storedAmount = record === null ? null : electric ? record.kwh : record.liters
  const amount =
    volume === ''
      ? null
      : volume === initial.volume
        ? storedAmount
        : electric
          ? Math.round(Number(volume) * 100) / 100
          : toLiters(unitSystem, Number(volume))
  const costMinor =
    totalCost === ''
      ? null
      : totalCost === initial.cost
        ? (record?.totalCost ?? null)
        : toMinor(Number(totalCost), currency)

  // 주행거리 판정 규칙은 shared/lib/odometer. 막지 않고 안내만
  const past = odometer !== '' && looksPast(odometerKm, baseOdometer)
  const bigJump = odometer !== '' && looksBigJump(odometerKm, baseOdometer)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    // 저장 전 경고를 모아 한 번만 확인
    // 주행거리 그대로: 미리 채운 값을 안 고친 실수 의심. 직전 주유와 비교하지 않아 연비 여부는 단정 못 함
    // 주유량·금액 비움: 각각 못 하게 되는 일 안내
    const warnings: string[] = []

    if (record === null && odometerKm === baseOdometer) {
      warnings.push((electric ? t.charge.form : t.fuel.form).warnSameOdometer(f.distance(baseOdometer)))
    }
    // 수정 시에는 이번에 새로 비운 경우만
    if (amount === null && (record === null || storedAmount !== null)) {
      warnings.push(electric ? t.charge.form.warnNoAmount : t.fuel.form.warnNoVolume)
    }
    if (costMinor === null && (record === null || record.totalCost !== null)) {
      warnings.push(electric ? t.charge.form.warnNoCost : t.fuel.form.warnNoCost)
    }
    if (bigJump) {
      // 급증은 되돌리기 어려움. force 정정으로만 복구
      warnings.push(t.fuel.form.warnBigJump(f.distance(baseOdometer), f.distance(odometerKm)))
    }

    if (warnings.length > 0) {
      const confirmed = await dialog.confirm(
        `${t.fuel.form.confirmIntro}\n\n${warnings.join('\n')}\n\n${t.fuel.form.confirmOutro}`,
      )
      if (!confirmed) {
        return
      }
    }

    setPending(true)

    try {
      if (record === null) {
        const request = {
          fueledAt,
          odometer: odometerKm,
          energy,
          liters: electric ? null : amount,
          kwh: electric ? amount : null,
          totalCost: costMinor,
          memo: memo === '' ? undefined : memo,
          fullTank,
          fuelType: electric ? null : fuelType,
        }
        await registerFuelRecord(vehicleId, request, keyFor(request))
        saved(request)
      } else {
        // 바뀐 필드만. 비움은 clear 플래그
        const request = {
          fueledAt: fueledAt === record.fueledAt ? undefined : fueledAt,
          odometer: odometerKm === record.odometer ? undefined : odometerKm,
          liters: !electric && amount !== null && amount !== record.liters ? amount : undefined,
          clearLiters: !electric && amount === null && record.liters !== null ? true : undefined,
          kwh: electric && amount !== null && amount !== record.kwh ? amount : undefined,
          clearKwh: electric && amount === null && record.kwh !== null ? true : undefined,
          totalCost: costMinor !== null && costMinor !== record.totalCost ? costMinor : undefined,
          clearTotalCost: costMinor === null && record.totalCost !== null ? true : undefined,
          memo: memo === (record.memo ?? '') ? undefined : memo,
          fullTank: fullTank === record.fullTank ? undefined : fullTank,
          fuelType: fuelType !== null && fuelType !== record.fuelType ? fuelType : undefined,
          clearFuelType: fuelType === null && record.fuelType !== null ? true : undefined,
        }

        // 변경 없으면 요청 생략
        if (Object.values(request).every((value) => value === undefined)) {
          onCancel()
          return
        }

        await updateFuelRecord(vehicleId, record.id, request)
      }

      onSaved()
    } catch (caught) {
      setError(errorMessage(caught, t, t.fuel.form.failed))
      setPending(false)
    }
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
      {/* 플러그인의 새 기록만 고름. 고친 기록은 에너지가 바뀌지 않음(양의 단위가 뒤바뀜) */}
      {record === null && powertrain === 'PLUG_IN_HYBRID' && (
        <Field label={t.charge.form.energy} htmlFor="fuel-energy">
          <NativeSelect id="fuel-energy" value={energy} onChange={(next) => setEnergy(next as Energy)}>
            {ENERGIES.map((option) => (
              <option key={option} value={option}>
                {t.charge.form.energies[option]}
              </option>
            ))}
          </NativeSelect>
        </Field>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={electric ? t.charge.form.date : t.fuel.form.date} htmlFor="fuel-date">
          <DateInput id="fuel-date" required value={fueledAt} onChange={setFueledAt} />
        </Field>

        <Field
          label={t.fuel.form.odometer(f.distanceUnit)}
          htmlFor="fuel-odometer"
          // 상태별 도움말. 비었을 때 우선
          hint={
            odometer === ''
              ? (electric ? t.charge.form : t.fuel.form).odometerEmpty
              : past
                ? t.odometerHints.past(f.distance(baseOdometer))
                : bigJump
                  ? t.odometerHints.bigJump(f.distance(baseOdometer))
                  : t.fuel.form.odometerHint
          }
        >
          <Input
            id="fuel-odometer"
            type="number"
            // 주행거리에 첫 포커스
            autoFocus
            required
            min={0}
            max={Math.floor(fromKm(unitSystem, MAX_ODOMETER))}
            className="tabular-nums"
            value={odometer}
            onChange={(event) => setOdometer(event.target.value)}
          />
        </Field>
      </div>

      {!electric && <FuelTypeSelect id="fuel-type" value={fuelType} onChange={setFuelType} />}

      <div className="grid gap-5 sm:grid-cols-2">
        {/* step 0.01: 소수 2자리. 상한은 서버 BigDecimal(6,2) 를 화면 단위로 */}
        <Field
          label={electric ? t.charge.form.amount : t.fuel.form.volume(f.volumeUnit)}
          htmlFor="fuel-liters"
          // 선택 입력. 비우면 못 하게 되는 일만 안내
          hint={volume === '' ? (electric ? t.charge.form.amountEmpty : t.fuel.form.volumeEmpty) : undefined}
        >
          <Input
            id="fuel-liters"
            type="number"
            // 0.002gal(0.0076L) 이 0.01L 로 반올림되는 가장 작은 갤런
            min={volumeDecimals === 3 ? 0.002 : 0.01}
            max={electric ? MAX_KWH : Math.floor(fromLiters(unitSystem, MAX_LITERS) * volumeScale) / volumeScale}
            step={1 / volumeScale}
            className="tabular-nums"
            placeholder={electric ? '42.80' : f.volumeUnit === 'gal' ? '9.87' : '32.45'}
            value={volume}
            onChange={(event) => edit('volume', event.target.value)}
          />
        </Field>

        <Field
          label={t.fuel.form.cost(currency)}
          htmlFor="fuel-cost"
          hint={totalCost === '' ? (electric ? t.charge.form : t.fuel.form).costEmpty : undefined}
        >
          <Input
            id="fuel-cost"
            type="number"
            min={0}
            max={maxMajor(currency)}
            step={inputStep(currency)}
            className="tabular-nums"
            value={totalCost}
            onChange={(event) => edit('cost', event.target.value)}
          />
        </Field>

        <Field label={t.fuel.form.price(amountUnit)} htmlFor="fuel-price" hint={t.fuel.form.priceHint}>
          <Input
            id="fuel-price"
            type="number"
            min={0}
            // 리터당 1,659.5원처럼 자리 수를 정할 수 없음. 저장하지 않는 값
            step="any"
            className="tabular-nums"
            value={price}
            onChange={(event) => edit('price', event.target.value)}
          />
        </Field>
      </div>

      {/* 덜 채운 주유는 다음 가득 주유의 구간에 합쳐 계산. 끄면 이 구간을 따로 나누지 않음 */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="fuel-full-tank"
          className="flex w-fit cursor-pointer items-center gap-2 text-body text-foreground"
        >
          <input
            id="fuel-full-tank"
            type="checkbox"
            className="size-4 accent-primary"
            checked={fullTank}
            aria-describedby="fuel-full-tank-hint"
            onChange={(event) => setFullTank(event.target.checked)}
          />
          {electric ? t.charge.form.full : t.fuel.form.fullTank}
        </label>
        <p id="fuel-full-tank-hint" className="text-caption text-muted-foreground">
          {electric
            ? fullTank
              ? t.charge.form.fullHint
              : t.charge.form.partialHint
            : fullTank
              ? t.fuel.form.fullTankHint
              : t.fuel.form.partialHint}
        </p>
      </div>

      <Field label={t.fuel.form.memo} htmlFor="fuel-memo" hint={t.common.optional}>
        <Textarea
          id="fuel-memo"
          rows={2}
          maxLength={MAX_MEMO_LENGTH}
          placeholder={electric ? t.charge.form.memoPlaceholder : t.fuel.form.memoPlaceholder}
          value={memo}
          onChange={(event) => setMemo(event.target.value)}
        />
      </Field>

      {/* 사진은 기록 id 가 있어야 붙음. 등록 폼에서는 안내만 */}
      {record === null ? (
        <p className="text-caption text-muted-foreground">{t.photos.afterSave}</p>
      ) : (
        <RecordPhotos vehicleId={vehicleId} target="fuel-records" recordId={record.id} />
      )}

      {error !== null && <ErrorText message={error} />}

      <FormActions>
        <Button type="submit" disabled={pending}>
          {pending ? t.common.saving : record === null ? t.common.register : t.common.save}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t.common.cancel}
        </Button>
      </FormActions>
    </form>
  )
}
