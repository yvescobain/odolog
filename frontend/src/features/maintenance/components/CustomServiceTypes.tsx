import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router'

import { Button } from '@/shared/ui/base/button'
import { Input } from '@/shared/ui/base/input'
import { Field } from '@/shared/ui/form/field'
import { FormActions } from '@/shared/ui/layout/page'
import { ErrorText, Skeleton } from '@/shared/ui/state'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { useI18n } from '@/shared/i18n/I18nContext'
import type { I18nValue } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { useFocusReturn } from '@/shared/lib/hooks/useFocusReturn'
import { MAX_INTERVAL_KM, MAX_INTERVAL_MONTHS, MAX_SERVICE_TYPE_NAME_LENGTH } from '@/shared/lib/limits'
import { fromKm, toKm } from '@/shared/lib/units'
import { queryKeys } from '@/shared/api/queryKeys'
import {
  createCustomServiceType,
  deleteCustomServiceType,
  fetchCustomServiceTypes,
  updateCustomServiceType,
} from '@/features/maintenance/api/endpoints'
import type { CustomServiceType } from '@/features/maintenance/api/types'

type Editing = 'closed' | 'new' | CustomServiceType

/** 내 정보의 내 정비 종류. 모든 차가 함께 쓰는 종류라 차량 화면이 아니라 여기 */
export function CustomServiceTypes() {
  const i18n = useI18n()
  const { t } = i18n
  const dialog = useDialog()
  const queryClient = useQueryClient()
  const { data, isPending, error } = useQuery({
    queryKey: queryKeys.serviceTypes(),
    queryFn: fetchCustomServiceTypes,
  })

  const [editing, setEditing] = useState<Editing>('closed')
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [opener, setOpener] = useState<HTMLElement | null>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  useFocusReturn(editing !== 'closed', opener, addButtonRef)

  // 다음 정비 카드의 링크(#service-types)로 왔으면 목록을 받은 뒤 이 자리로. 라우터는 해시로 스크롤하지 않음
  const { hash } = useLocation()
  const sectionRef = useRef<HTMLDivElement>(null)
  const loaded = data !== undefined
  useEffect(() => {
    if (hash === '#service-types' && loaded) sectionRef.current?.scrollIntoView({ block: 'start' })
  }, [hash, loaded])

  // 이름·주기가 기록과 다음 정비에 실려 차량 캐시는 버림(다시 열 때 옛 이름이 먼저 보이지 않게)
  async function refresh() {
    queryClient.removeQueries({ queryKey: queryKeys.allVehicles() })
    await queryClient.invalidateQueries({ queryKey: queryKeys.serviceTypes() })
  }

  async function handleDelete(type: CustomServiceType) {
    const confirmed = await dialog.confirm(t.maintenance.custom.deleteConfirm(type.name), {
      confirmLabel: t.common.delete,
      destructive: true,
    })
    if (!confirmed) return

    setActionError(null)
    setBusy(type.id)
    try {
      await deleteCustomServiceType(type.id)
      if (editing !== 'closed' && editing !== 'new' && editing.id === type.id) setEditing('closed')
      await refresh()
    } catch (caught) {
      setActionError(errorMessage(caught, t, t.maintenance.custom.deleteFailed))
    } finally {
      setBusy(null)
    }
  }

  return (
    // 차량 화면의 다음 정비 카드가 이 자리로 이어줌
    <div id="service-types" ref={sectionRef} className="flex scroll-mt-24 flex-col gap-6">
      {editing !== 'closed' && (
        <div className="form-open">
          <div>
            <TypeForm
              key={editing === 'new' ? 'new' : editing.id}
              type={editing === 'new' ? null : editing}
              onSaved={() => {
                setEditing('closed')
                void refresh()
              }}
              onCancel={() => setEditing('closed')}
            />
          </div>
        </div>
      )}

      {error !== null && <ErrorText message={errorMessage(error, t, t.maintenance.custom.loadFailed)} />}
      {actionError !== null && <ErrorText message={actionError} />}

      {isPending ? (
        <Skeleton className="h-10" />
      ) : data === undefined ? null : data.length === 0 ? (
        <p className="text-caption leading-relaxed text-muted-foreground">{t.maintenance.custom.empty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {data.map((type) => (
            <li key={type.id} className="group flex flex-wrap items-baseline gap-x-4 gap-y-2 py-4 first:pt-0 last:pb-0">
              <span className="min-w-0 flex-1 text-body font-medium tracking-[-0.01em] text-strong">{type.name}</span>
              <span className="text-caption tabular-nums text-muted-foreground">{describeInterval(type, i18n)}</span>
              <span className="ml-auto flex shrink-0 gap-0.5">
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={busy === type.id}
                  onClick={(event) => {
                    setOpener(event.currentTarget)
                    setEditing(type)
                  }}
                  aria-label={t.common.editOf(type.name)}
                >
                  {t.common.edit}
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={busy === type.id}
                  onClick={() => void handleDelete(type)}
                  aria-label={t.common.deleteOf(type.name)}
                >
                  {t.common.delete}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {editing === 'closed' && (
        <div>
          <Button
            ref={addButtonRef}
            size="sm"
            variant="secondary"
            onClick={(event) => {
              setOpener(event.currentTarget)
              setEditing('new')
            }}
          >
            {t.maintenance.custom.add}
          </Button>
        </div>
      )}
    </div>
  )
}

/** "40,000 km · 12개월마다" */
function describeInterval(type: CustomServiceType, { t, f }: I18nValue) {
  const parts: string[] = []
  if (type.intervalKm !== null) parts.push(f.distance(type.intervalKm))
  if (type.intervalMonths !== null) parts.push(t.maintenance.custom.months(f.count(type.intervalMonths)))
  return t.maintenance.custom.every(parts.join(' · '))
}

/** 등록·수정 공용. 칸 셋을 늘 함께(전체 교체). 손대지 않은 거리 칸은 저장값(km) 그대로 */
function TypeForm({
  type,
  onSaved,
  onCancel,
}: {
  type: CustomServiceType | null
  onSaved: () => void
  onCancel: () => void
}) {
  const { t, f, unitSystem } = useI18n()
  const [name, setName] = useState(type?.name ?? '')
  const [initialKm] = useState(
    type === null || type.intervalKm === null ? '' : String(Math.round(fromKm(unitSystem, type.intervalKm))),
  )
  const [km, setKm] = useState(initialKm)
  const [months, setMonths] = useState(type?.intervalMonths == null ? '' : String(type.intervalMonths))
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (km === '' && months === '') {
      setError(t.maintenance.custom.needInterval)
      return
    }

    const request = {
      name,
      intervalKm: km === '' ? null : km === initialKm ? (type?.intervalKm ?? null) : toKm(unitSystem, Number(km)),
      intervalMonths: months === '' ? null : Number(months),
    }
    setPending(true)
    try {
      if (type === null) await createCustomServiceType(request)
      else await updateCustomServiceType(type.id, request)
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught, t, t.maintenance.custom.saveFailed))
      setPending(false)
    }
  }

  return (
    <form className="flex flex-col gap-5 rounded-xl border border-border bg-sunken p-4 sm:p-6" onSubmit={handleSubmit}>
      <Field label={t.maintenance.custom.name} htmlFor="service-type-name">
        <Input
          id="service-type-name"
          autoFocus
          required
          maxLength={MAX_SERVICE_TYPE_NAME_LENGTH}
          placeholder={t.maintenance.custom.namePlaceholder}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.maintenance.custom.intervalDistance(f.distanceUnit)} htmlFor="service-type-km">
          <Input
            id="service-type-km"
            type="number"
            min={1}
            max={Math.floor(fromKm(unitSystem, MAX_INTERVAL_KM))}
            className="tabular-nums"
            value={km}
            onChange={(event) => setKm(event.target.value)}
          />
        </Field>
        <Field label={t.maintenance.custom.intervalMonths} htmlFor="service-type-months">
          <Input
            id="service-type-months"
            type="number"
            min={1}
            max={MAX_INTERVAL_MONTHS}
            className="tabular-nums"
            value={months}
            onChange={(event) => setMonths(event.target.value)}
          />
        </Field>
      </div>

      <p className="text-caption leading-relaxed text-muted-foreground">{t.maintenance.custom.intervalHint}</p>

      {error !== null && <ErrorText message={error} />}

      <FormActions>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t.common.saving : type === null ? t.common.register : t.common.save}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {t.common.cancel}
        </Button>
      </FormActions>
    </form>
  )
}
