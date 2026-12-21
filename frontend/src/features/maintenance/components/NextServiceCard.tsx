import { Fragment, useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { ErrorText, Skeleton } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import type { I18nValue } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { queryKeys } from '@/shared/api/queryKeys'
import { fromKm, toKm } from '@/shared/lib/units'
import { Button } from '@/shared/ui/base/button'
import { Field } from '@/shared/ui/form/field'
import { Input } from '@/shared/ui/base/input'
import { FormActions } from '@/shared/ui/layout/page'
import {
  changeServiceInterval,
  fetchNextServices,
} from '@/features/maintenance/api/endpoints'
import type { NextServiceResponse, TypeChoice } from '@/features/maintenance/api/types'
import { choiceOf, serviceTypeName } from '@/features/maintenance/components/serviceTypeName'
import { describeRemaining } from '@/features/maintenance/components/remainingText'
import { MAX_INTERVAL_KM, MAX_INTERVAL_MONTHS } from '@/shared/lib/limits'

/**
 * 종류별 다음 정비 시점. 요청 1번, 이력 있는 종류만
 * 정비·주유·주행거리 변경 시 캐시 무효화로 재조회
 */
export function NextServiceCard({
  vehicleId,
  canEditIntervals = true,
}: {
  vehicleId: string
  /** 주기는 차의 설정이라 주인만. 공유받은 차는 고치는 버튼을 숨김 */
  canEditIntervals?: boolean
}) {
  const i18n = useI18n()
  const { t } = i18n
  const queryClient = useQueryClient()
  const { data: results, isPending: loading, error } = useQuery({
    queryKey: queryKeys.nextServices(vehicleId),
    queryFn: () => fetchNextServices(vehicleId),
  })

  // 주기 편집 중인 종류. 한 번에 하나
  const [editing, setEditing] = useState<TypeChoice | null>(null)

  // 껍데기는 항상 렌더. 아래 내용 튐 방지
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.maintenance.next.title}</CardTitle>
        <CardDescription>{t.maintenance.next.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {loading && (
          <div className="flex flex-col gap-5">
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-4" />
            ))}
          </div>
        )}

        {/* 다시 읽다 실패하면 옛 목록 위에 한 줄. 목록과 열어 둔 주기 폼은 그대로 */}
        {!loading && error !== null && (
          <ErrorText
            className={results === undefined ? undefined : 'mb-5'}
            message={errorMessage(error, t, t.maintenance.next.loadFailed)}
          />
        )}

        {!loading && results !== undefined && results.length === 0 && (
          <p className="text-caption leading-relaxed text-muted-foreground">
            {t.maintenance.next.empty}
          </p>
        )}

        {!loading && results !== undefined && results.length > 0 && (
          // divide-y: 항목 사이에만 선
          <ul className="divide-y divide-border">
            {results.map((result) => {
              const key = choiceOf(result.type, result.customTypeId)
              const name = serviceTypeName(t, result.type, result.customTypeName)
              return (
                // 넓은 화면 3열(종류 / 마지막 정비 / 다음 정비), 좁으면 2열
                // 좁으면 양쪽 모두 줄바꿈. 다음 정비 문구는 가장 긴 덩어리 폭을 보장
                <li
                  key={key}
                  className="grid grid-cols-[auto_minmax(min-content,1fr)] items-baseline gap-x-4 gap-y-1.5 py-5 first:pt-0 last:pb-0 md:grid-cols-[10rem_minmax(0,1fr)_auto] md:gap-x-6"
                >
                  {/* 배지는 자리가 모자라면 이름 아래로 */}
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-body font-medium tracking-[-0.015em] text-strong">{name}</span>
                    {/* 지남 표시. 빨강(실패) 대신 테두리 + strong */}
                    {result.overdue && (
                      <span className="shrink-0 rounded-full border border-strong/30 px-2 py-0.5 text-unit font-medium text-strong">
                        {t.maintenance.next.overdue}
                      </span>
                    )}
                    {/* 곧. 지남보다 한 단계 낮은 대비(기본 괘선 + 보조 글자) */}
                    {result.dueSoon && (
                      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-unit text-muted-foreground">
                        {t.maintenance.next.dueSoon}
                      </span>
                    )}
                  </span>

                  {/* 좁으면 아래 줄 전체 폭. 오른쪽 열 폭에 눌려 세 줄로 접히지 않게 */}
                  <span className="order-3 col-span-full text-caption tabular-nums text-muted-foreground md:order-none md:col-auto">
                    {describeLast(result, i18n)}
                  </span>

                  {/* 주기 버튼은 자리가 모자라면 문구 아래로 */}
                  <span className="flex flex-wrap items-baseline justify-end gap-x-2 gap-y-1 text-right">
                    <span
                      className={`text-caption tabular-nums ${
                        result.overdue ? 'font-medium text-strong' : 'text-foreground'
                      }`}
                    >
                      {describeNext(result, i18n)}
                    </span>
                    {/* 만든 종류의 주기는 종류 자체에서(모든 차 공통). 차량별 덮어쓰기 없음
                        음수 여백 + 안쪽 여백: 글자 자리는 그대로 두고 누를 자리만 키움 */}
                    {!canEditIntervals ? null : result.customTypeId !== null ? (
                      <Link
                        to="/me#service-types"
                        className="-mx-2 -my-3 shrink-0 px-2 py-3 whitespace-nowrap text-unit text-muted-foreground underline-offset-4 transition-opacity duration-200 ease-apple hover:opacity-70 hover:underline"
                        aria-label={t.maintenance.next.customIntervalLabel(name)}
                      >
                        {t.maintenance.next.customInterval}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="-mx-2 -my-3 shrink-0 px-2 py-3 whitespace-nowrap text-unit text-muted-foreground underline-offset-4 transition-opacity duration-200 ease-apple hover:opacity-70 hover:underline"
                        aria-expanded={editing === key}
                        onClick={() => setEditing(editing === key ? null : key)}
                        // 종류마다 같은 글자라 이름에 종류를 붙임
                        aria-label={`${name} ${
                          result.customized ? t.maintenance.next.intervalCustomized : t.maintenance.next.interval
                        }`}
                      >
                        {result.customized ? t.maintenance.next.intervalCustomized : t.maintenance.next.interval}
                      </button>
                    )}
                  </span>

                  {editing === key && (
                    // 편집 폼은 행 전체 폭. 좁으면 order-3 인 마지막 줄보다 아래
                    <div className="order-4 col-span-full md:order-none">
                      <IntervalForm
                        vehicleId={vehicleId}
                        result={result}
                        onSaved={() => {
                          setEditing(null)
                          void queryClient.invalidateQueries({ queryKey: queryKeys.nextServices(vehicleId) })
                        }}
                        onCancel={() => setEditing(null)}
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

/** 차량별 주기 편집. 두 칸을 항상 함께 전송(전체 교체), 비우면 기본값 */
function IntervalForm({
  vehicleId,
  result,
  onSaved,
  onCancel,
}: {
  vehicleId: string
  result: NextServiceResponse
  onSaved: () => void
  onCancel: () => void
}) {
  const { t, f, unitSystem } = useI18n()
  // 거리 주기는 화면 단위(마일)로 보여 주고 km 로 저장
  const shown = (km: number) => String(Math.round(fromKm(unitSystem, km)))

  // 직접 정한 칸만 채우고 기본값 칸은 비움. 기본값을 채우면 그대로 저장 시 설정으로 굳음
  // 기본값은 placeholder(비우면 쓰일 값). 처음 값을 기억해 손대지 않으면 저장값(km) 그대로
  const [initialKm] = useState(result.customIntervalKm === null ? '' : shown(result.customIntervalKm))
  const [km, setKm] = useState(initialKm)
  const [months, setMonths] = useState(
    result.customIntervalMonths === null ? '' : String(result.customIntervalMonths),
  )
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setPending(true)

    try {
      await changeServiceInterval(vehicleId, result.type, {
        intervalKm: km === '' ? null : km === initialKm ? result.customIntervalKm : toKm(unitSystem, Number(km)),
        intervalMonths: months === '' ? null : Number(months),
      })
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught, t, t.maintenance.next.intervalFailed))
      setPending(false)
    }
  }

  return (
    // 펼침 연출. 닫을 때는 없음
    <form className="form-open" onSubmit={handleSubmit}>
      {/* 감싸는 div: 잘리는 선을 바깥으로 미는 여백이 면 안쪽에 들어가지 않게 */}
      <div>
        <div className="flex flex-col gap-4 rounded-xl bg-sunken p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t.maintenance.next.intervalDistance(f.distanceUnit)}
              htmlFor={`interval-km-${result.type}`}
              hint={km === '' ? t.maintenance.next.intervalEmptyHint : undefined}
            >
              <Input
                id={`interval-km-${result.type}`}
                type="number"
                autoFocus
                min={1}
                max={Math.floor(fromKm(unitSystem, MAX_INTERVAL_KM))}
                placeholder={result.defaultIntervalKm === null ? t.common.none : shown(result.defaultIntervalKm)}
                className="tabular-nums"
                value={km}
                onChange={(event) => setKm(event.target.value)}
              />
            </Field>

            <Field
              label={t.maintenance.next.intervalMonths}
              htmlFor={`interval-months-${result.type}`}
              hint={months === '' ? t.maintenance.next.intervalEmptyHint : undefined}
            >
              <Input
                id={`interval-months-${result.type}`}
                type="number"
                min={1}
                max={MAX_INTERVAL_MONTHS}
                placeholder={
                  result.defaultIntervalMonths === null ? t.common.none : String(result.defaultIntervalMonths)
                }
                className="tabular-nums"
                value={months}
                onChange={(event) => setMonths(event.target.value)}
              />
            </Field>
          </div>

          <p className="text-caption leading-relaxed text-muted-foreground">
            {t.maintenance.next.intervalNote}
          </p>

          {error !== null && <ErrorText message={error} />}

          <FormActions>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? t.common.saving : t.common.save}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
              {t.common.cancel}
            </Button>
          </FormActions>
        </div>
      </div>
    </form>
  )
}

/** 마지막 정비 시점 */
function describeLast(result: NextServiceResponse, { t, f }: I18nValue) {
  // 날짜·거리 안에서는 줄바꿈하지 않게 줄바꿈 없는 공백
  const parts = [f.date(result.lastServiceDate).replaceAll(' ', '\u00a0')]
  if (result.lastServiceOdometer !== null) {
    parts.push(f.distance(result.lastServiceOdometer).replaceAll(' ', '\u00a0'))
  }

  return t.maintenance.next.last(parts.join(' · '))
}

/** 다음 정비 시점. 주기 없음(OTHER) 또는 계산값. 거리·날짜는 각각 한 덩어리로 줄바꿈 */
function describeNext(result: NextServiceResponse, i18n: I18nValue) {
  const { t, f } = i18n
  const parts: string[] = []
  if (result.nextServiceOdometer !== null) {
    parts.push(f.distance(result.nextServiceOdometer))
  }
  if (result.nextServiceDate !== null) {
    parts.push(f.date(result.nextServiceDate))
  }

  if (parts.length === 0) {
    return t.maintenance.next.noInterval
  }
  const remaining = describeRemaining(result, i18n)

  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={part}>
          {index > 0 && t.maintenance.next.or}
          <span className="whitespace-nowrap">{part}</span>
        </Fragment>
      ))}
      {/* 남은(지난) 양. 홈과 같은 문구. 지났으면 위 글자처럼 진하게, 아니면 보조 글자 */}
      {remaining !== null && (
        <span className={`block [word-break:keep-all] ${result.overdue ? '' : 'font-normal text-muted-foreground'}`}>
          {remaining}
        </span>
      )}
      {/* 예상은 판정이 아니라 보조 글자로 한 줄 아래 */}
      {result.estimatedServiceDate !== null && (
        <span className="block whitespace-nowrap text-muted-foreground" title={t.maintenance.next.estimatedHint}>
          {t.maintenance.next.estimated(f.date(result.estimatedServiceDate))}
        </span>
      )}
    </>
  )
}
