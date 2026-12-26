import { useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'

import { Button } from '@/shared/ui/base/button'
import { NativeSelect } from '@/shared/ui/form/native-select'
import { Field } from '@/shared/ui/form/field'
import { FormActions } from '@/shared/ui/layout/page'
import { Input } from '@/shared/ui/base/input'
import { DateInput } from '@/shared/ui/form/date-input'
import { Textarea } from '@/shared/ui/base/textarea'
import { ErrorText } from '@/shared/ui/state'
import { useSaveKeys } from '@/shared/lib/hooks/useSaveKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { todayString } from '@/shared/lib/format'
import { MAX_MEMO_LENGTH, MAX_ODOMETER } from '@/shared/lib/limits'
import { fromMinor, inputStep, maxMajor, toMinor } from '@/shared/lib/money'
import { looksBigJump, looksPast } from '@/shared/lib/odometer'
import type { MaintenancePreset } from '@/shared/lib/newMaintenance'
import { fromKm, toKm } from '@/shared/lib/units'
import { queryKeys } from '@/shared/api/queryKeys'
import { fetchVehicleServiceTypes, registerRecord, updateRecord } from '@/features/maintenance/api/endpoints'
import { SERVICE_TYPES, SERVICE_TYPE_GROUPS } from '@/features/maintenance/api/types'
import type {
  MaintenanceRecordResponse,
  MaintenanceRecordUpdateRequest,
  TypeChoice,
} from '@/features/maintenance/api/types'
import { choiceOf, splitChoice } from '@/features/maintenance/components/serviceTypeName'
import { RecordPhotos } from '@/features/photos/components/RecordPhotos'

interface Props {
  vehicleId: string
  /** 새 기록 금액의 통화(차 주인의 설정). 없으면 내 통화 */
  currency?: string
  /** null 이면 등록, 값이 있으면 수정 */
  record: MaintenanceRecordResponse | null
  /** 다른 화면에서 고르고 온 종류. 새 기록에서만 */
  preset?: MaintenancePreset | null
  /** 등록 시 주행거리 기본값(차량의 현재 값, km) */
  defaultOdometer: number
  /** 저장한 종류 전달. 목록 필터 해제 판단용 */
  onSaved: (savedType: TypeChoice) => void
  onCancel: () => void
}

export function MaintenanceForm({ vehicleId, currency: vehicleCurrency, record, preset = null, defaultOdometer, onSaved, onCancel }: Props) {
  const { t, f, unitSystem, timeZone, currency: userCurrency } = useI18n()
  const dialog = useDialog()
  const { keyFor, saved } = useSaveKeys()

  // 판정 기준(km). 열어 둔 사이 차량 값이 바뀌면 아래에서 칸과 함께 따라감
  const [baseOdometer, setBaseOdometer] = useState(defaultOdometer)
  // 금액이 있는 기록은 그 통화, 금액이 비어 있던 기록·등록은 지금 사용자 통화. 서버도 같은 규칙
  const currency = record != null && record.cost !== null ? record.currency : (vehicleCurrency ?? userCurrency)

  // 입력칸은 화면 단위(마일·달러). 처음 값 문자열을 기억해 손대지 않은 칸은 저장값 그대로 전송
  // 비용·주행거리는 모르면 빈칸(null). 등록은 주행거리만 차량 값으로 미리 채움
  const [initialOdometerKm, setInitialOdometerKm] = useState(record === null ? defaultOdometer : record.serviceOdometer)
  const [initialOdometer, setInitialOdometer] = useState(
    initialOdometerKm === null ? '' : String(Math.round(fromKm(unitSystem, initialOdometerKm))),
  )
  const [initialCost] = useState(
    record === null || record.cost === null ? '' : String(fromMinor(record.cost, currency)),
  )

  // 새 기록은 고르기 전까지 비움. 기본값이 있으면 그냥 누른 등록이 그 종류의 주기를 오늘로 되돌림
  // 다른 화면에서 종류를 누르고 온 것은 고른 것과 같음
  const initialChoice: TypeChoice | '' =
    record !== null
      ? choiceOf(record.type, record.customTypeId)
      : preset !== null && preset.customTypeName === null
        ? (SERVICE_TYPES.find((name) => name === preset.type) ?? '')
        : ''
  const [type, setType] = useState<TypeChoice | ''>(initialChoice)
  // 만든 종류(공유받은 차면 주인의 것). 못 읽어도 기본 종류로는 적을 수 있어 오류를 띄우지 않음
  const { data: customTypes = [] } = useQuery({
    queryKey: queryKeys.vehicleServiceTypes(vehicleId),
    queryFn: () => fetchVehicleServiceTypes(vehicleId),
  })
  // 고치는 기록의 종류가 목록에 아직 없으면(읽는 중) 선택지를 잃지 않게 그 이름으로 둠
  const customOptions =
    record?.customTypeId != null && !customTypes.some((custom) => custom.id === record.customTypeId)
      ? [...customTypes, { id: record.customTypeId, name: record.customTypeName ?? '' }]
      : customTypes
  // 만든 종류는 이름으로 넘어옴. 목록을 받은 뒤 한 번만, 그 사이 직접 골랐으면 그대로
  const [presetName, setPresetName] = useState(record === null ? (preset?.customTypeName ?? null) : null)
  const presetCustom = presetName === null ? undefined : customTypes.find((custom) => custom.name === presetName)
  if (presetCustom !== undefined) {
    setPresetName(null)
    if (type === '') setType(`custom:${presetCustom.id}`)
  }
  const [description, setDescription] = useState(record?.description ?? '')
  const [cost, setCost] = useState(initialCost)
  const [serviceOdometer, setServiceOdometer] = useState(initialOdometer)
  const [serviceDate, setServiceDate] = useState(record?.serviceDate ?? todayString(timeZone))
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // 날짜를 바꿔 미리 채운 주행거리를 비웠는지. 오늘로 돌아오면 되살림
  const [odometerAutoCleared, setOdometerAutoCleared] = useState(false)

  // 다른 카드가 차량 주행거리를 바꾸면 판정 기준을 새 값으로. 등록의 손대지 않은 칸도 같이 바꿔 보이는 값 = 보내는 값
  if (defaultOdometer !== baseOdometer) {
    setBaseOdometer(defaultOdometer)
    if (record === null) {
      const next = String(Math.round(fromKm(unitSystem, defaultOdometer)))
      setInitialOdometerKm(defaultOdometer)
      setInitialOdometer(next)
      if (serviceOdometer === initialOdometer) setServiceOdometer(next)
    }
  }

  /** 등록에서 미리 채운 주행거리는 오늘 값. 다른 날짜면 그때 값을 모르므로 손대지 않은 칸만 비움 */
  function changeServiceDate(next: string) {
    setServiceDate(next)
    if (record !== null) return

    const today = todayString(timeZone)
    if (next !== today && serviceOdometer === initialOdometer) {
      setServiceOdometer('')
      setOdometerAutoCleared(true)
    } else if (next === today && odometerAutoCleared && serviceOdometer === '') {
      setServiceOdometer(initialOdometer)
      setOdometerAutoCleared(false)
    }
  }

  // 판정·전송은 km. 손대지 않았으면 원래 km 그대로(마일 왕복 오차 차단). 빈칸은 null(Number('') 는 0)
  const odometerKm =
    serviceOdometer === ''
      ? null
      : serviceOdometer === initialOdometer
        ? initialOdometerKm
        : toKm(unitSystem, Number(serviceOdometer))
  const costMinor =
    cost === '' ? null : cost === initialCost ? (record?.cost ?? null) : toMinor(Number(cost), currency)

  // 주행거리 판정 규칙은 shared/lib/odometer. 안내만
  const past = odometerKm !== null && looksPast(odometerKm, baseOdometer)
  const bigJump = odometerKm !== null && looksBigJump(odometerKm, baseOdometer)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    // select 의 required 가 먼저 막음
    if (type === '') return

    // 급증은 되돌리기 어려움. force 정정으로만 복구
    if (bigJump) {
      const confirmed = await dialog.confirm(
        t.odometerHints.bigJumpConfirm(f.distance(baseOdometer), f.distance(odometerKm ?? 0)),
      )
      if (!confirmed) {
        return
      }
    }

    setPending(true)

    try {
      if (record === null) {
        const request = {
          ...splitChoice(type),
          description,
          cost: costMinor,
          serviceOdometer: odometerKm,
          serviceDate,
        }
        await registerRecord(vehicleId, request, keyFor(request))
        saved(request)
      } else {
        // 바뀐 필드만
        const request: MaintenanceRecordUpdateRequest = {}
        // 종류와 만든 종류는 한 짝으로
        if (type !== initialChoice) Object.assign(request, splitChoice(type))
        if (description !== (record.description ?? '')) request.description = description
        // 비움은 clear 플래그. null 을 보내면 '안 보냄' 과 구분되지 않음
        if (costMinor !== record.cost) {
          if (costMinor === null) request.clearCost = true
          else request.cost = costMinor
        }
        if (odometerKm !== record.serviceOdometer) {
          if (odometerKm === null) request.clearServiceOdometer = true
          else request.serviceOdometer = odometerKm
        }
        if (serviceDate !== record.serviceDate) request.serviceDate = serviceDate

        // 변경 없으면 요청 생략
        if (Object.keys(request).length === 0) {
          onCancel()
          return
        }

        await updateRecord(vehicleId, record.id, request)
      }

      onSaved(type)
    } catch (caught) {
      setError(errorMessage(caught, t, t.maintenance.form.failed))
    } finally {
      setPending(false)
    }
  }

  return (
    // 한 겹 안쪽 면(sunken). 카드 중첩 대신
    <form
      className="flex flex-col gap-5 rounded-xl border border-border bg-sunken p-4 sm:gap-6 sm:p-6"
      onSubmit={handleSubmit}
    >
      {/* 짝이 되는 값끼리 2열. sm 미만은 1열 */}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.maintenance.form.type} htmlFor="type">
          {/* 정비 종류에 첫 포커스 */}
          <NativeSelect id="type" autoFocus required value={type} onChange={(next) => setType(next as TypeChoice)}>
            <option value="" disabled>
              {t.maintenance.form.typePlaceholder}
            </option>
            {/* optgroup 으로 부위별 묶음 */}
            {SERVICE_TYPE_GROUPS.map((group) => (
              <optgroup key={group.key} label={t.serviceTypeGroups[group.key]}>
                {group.types.map((serviceType) => (
                  <option key={serviceType} value={serviceType}>
                    {t.serviceTypes[serviceType]}
                  </option>
                ))}
              </optgroup>
            ))}
            {customOptions.length > 0 && (
              <optgroup label={t.maintenance.customGroup}>
                {customOptions.map((custom) => (
                  <option key={custom.id} value={`custom:${custom.id}`}>
                    {custom.name}
                  </option>
                ))}
              </optgroup>
            )}
          </NativeSelect>
        </Field>

        <Field label={t.maintenance.form.date} htmlFor="serviceDate">
          {/* YYYY-MM-DD 문자열. 터치면 드럼 휠, 아니면 네이티브 date */}
          <DateInput id="serviceDate" required value={serviceDate} onChange={changeServiceDate} />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label={t.maintenance.form.odometer(f.distanceUnit)}
          htmlFor="serviceOdometer"
          // 비었을 때 안내 우선. 다음 정비 계산의 재료
          hint={
            serviceOdometer === ''
              ? odometerAutoCleared
                ? t.maintenance.form.odometerClearedForPast
                : t.maintenance.form.odometerEmpty
              : past
                ? t.odometerHints.past(f.distance(baseOdometer))
                : bigJump
                  ? t.odometerHints.bigJump(f.distance(baseOdometer))
                  : undefined
          }
        >
          <Input
            id="serviceOdometer"
            type="number"
            min={0}
            max={Math.floor(fromKm(unitSystem, MAX_ODOMETER))}
            className="tabular-nums"
            value={serviceOdometer}
            onChange={(event) => {
              setServiceOdometer(event.target.value)
              setOdometerAutoCleared(false)
            }}
          />
        </Field>

        {/* 선택 입력. 빈칸은 0 이 아니라 null 로 보냄(0원은 다른 사실) */}
        <Field
          label={t.maintenance.form.cost(currency)}
          htmlFor="cost"
          hint={cost === '' ? t.maintenance.form.costEmpty : undefined}
        >
          <Input
            id="cost"
            type="number"
            min={0}
            max={maxMajor(currency)}
            step={inputStep(currency)}
            className="tabular-nums"
            value={cost}
            onChange={(event) => setCost(event.target.value)}
          />
        </Field>
      </div>

      <Field label={t.maintenance.form.memo} htmlFor="description" hint={t.common.optional}>
        <Textarea
          id="description"
          rows={2}
          maxLength={MAX_MEMO_LENGTH}
          placeholder={t.maintenance.form.memoPlaceholder}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>

      {/* 사진은 기록 id 가 있어야 붙음. 등록 폼에서는 안내만 */}
      {record === null ? (
        <p className="text-caption text-muted-foreground">{t.photos.afterSave}</p>
      ) : (
        <RecordPhotos vehicleId={vehicleId} target="maintenance-records" recordId={record.id} />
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
