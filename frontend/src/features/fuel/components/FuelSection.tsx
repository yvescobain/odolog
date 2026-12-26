import { useImperativeHandle, useRef, useState } from 'react'
import type { Ref } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'

import { FuelForm } from '@/features/fuel/components/FuelForm'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { FoldButton } from '@/shared/ui/fold-button'
import { Pagination } from '@/shared/ui/pagination'
import { ErrorText, NoticeText, Skeleton, StableLabel } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { usePageInRange } from '@/shared/lib/hooks/usePageInRange'
import { useShownPage } from '@/shared/lib/hooks/useShownPage'
import { useFoldedRows } from '@/shared/lib/hooks/useFoldedRows'
import { useRecordList } from '@/shared/lib/hooks/useRecordList'
import type { RecordListHandle } from '@/shared/lib/hooks/useRecordList'
import { invalidateAfterFuel, queryKeys } from '@/shared/api/queryKeys'
import { deleteFuelRecord, fetchFuelRecords } from '@/features/fuel/api/endpoints'
import type { FuelRecordResponse, FuelType, VehiclePowertrain } from '@/features/fuel/api/types'
import { PhotoBadge } from '@/features/photos/components/PhotoBadge'
import { usePhotoCounts } from '@/features/photos/components/usePhotoCounts'

interface Props {
  vehicleId: string
  /** 새 기록 금액의 통화(차 주인의 설정). 없으면 내 통화 */
  currency?: string
  /** 차량 동력. 제목·문구와 폼의 주유·충전 고르기 */
  powertrain: VehiclePowertrain
  /** 차량의 유종. 새 기록의 기본값 */
  fuelType?: FuelType | null
  currentOdometer: number
  /** 기록 변경 시 부모에 알림. 차량 주행거리 409 문구 정리 */
  onChanged: () => void
  /** 차량 화면의 기록하기 버튼이 새 기록 폼을 열 때 */
  ref?: Ref<RecordListHandle>
}

export function FuelSection({ vehicleId, powertrain, fuelType, currency, currentOdometer, onChanged, ref }: Props) {
  const { t, f } = useI18n()
  const photoCounts = usePhotoCounts(vehicleId)
  const queryClient = useQueryClient()
  const [page, setPage] = useState(0)

  // 페이지를 옮기는 동안 직전 목록 유지. 깜빡임 방지
  const {
    data,
    isPending,
    isPlaceholderData,
    isError,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: queryKeys.fuelList(vehicleId, page),
    queryFn: () => fetchFuelRecords(vehicleId, page),
    placeholderData: keepPreviousData,
  })
  usePageInRange(data ?? null, setPage)

  // 삭제 시 다음 기록 연비 상승 안내. 구간이 적으면 서버가 못 잡는 경우 대비
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const list = useRecordList<FuelRecordResponse>({
    setPage,
    remove: (recordId) => deleteFuelRecord(vehicleId, recordId),
    confirmMessage: powertrain === 'ELECTRIC' ? t.fuel.deleteConfirmCharge : t.fuel.deleteConfirm,
    failedMessage: t.fuel.deleteFailed,
    afterChange: () => {
      onChanged()
      return invalidateAfterFuel(queryClient, vehicleId)
    },
    addButtonRef,
  })
  const { editing, setEditing, isDeleting } = list
  // 다른 기록을 고치는 중이면 그 폼을 지키고 열지 않음
  useImperativeHandle(ref, () => ({
    openNew: () => {
      if (editing === 'closed') list.openNew()
    },
  }))
  const { shown, changePage, error } = useShownPage({
    page,
    setPage: list.changePage,
    data,
    isPlaceholderData,
    isError,
    error: queryError,
    refetch,
  })

  // 변수로 받아 타입 좁히기
  const loadError = error !== null ? errorMessage(error, t, t.fuel.loadFailed) : null

  const rows = shown === undefined ? [] : list.visible(shown.items)
  const fold = useFoldedRows({ items: shown === undefined ? undefined : rows, total: shown?.totalElements ?? 0 })

  /** 뒤쪽 장에서 접으면 첫 장으로. 접은 목록은 늘 최근 기록 */
  function toggleFold() {
    if (!fold.folded && shown !== undefined && shown.page > 0) changePage(() => 0)
    fold.toggle()
  }

  // 전체의 첫 기록. 주행거리 내림차순이라 마지막 장의 마지막 행
  // 구간은 에너지마다 따로라 첫 기록도 같은 에너지 안에서. 플러그인은 주유·충전이 섞여 있음
  function isFirstRecord(index: number) {
    if (shown === undefined || shown.hasNext) return false
    const energy = rows[index].energy
    return rows.slice(index + 1).every((later) => later.energy !== energy)
  }

  return (
    <Card>
      {/* 좁은 화면은 줄바꿈으로 접기 */}
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-y-3">
        <CardTitle className="min-w-0">{t.fuel.titles[powertrain]}</CardTitle>
        {editing === 'closed' && (
          <Button ref={addButtonRef} size="sm" variant="secondary" onClick={list.openNew}>
            {t.fuel.adds[powertrain]}
          </Button>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        {editing !== 'closed' && (
          // 펼침 연출(폼 0.12s 지연). 닫을 때는 없음
          <div className="form-open">
            <div>
              {/* key 필수. 폼이 열린 채 다른 행을 고르면 이전 입력이 새 기록에 덮어써짐 */}
              <FuelForm
                key={editing === 'new' ? 'new' : editing.id}
                vehicleId={vehicleId}
                powertrain={powertrain}
                defaultFuelType={fuelType}
                currency={currency}
                record={editing === 'new' ? null : editing}
                defaultOdometer={currentOdometer}
                onSaved={() => {
                  fold.watch(editing === 'new' ? null : editing.id)
                  void list.saved(editing === 'new')
                }}
                onCancel={() => setEditing('closed')}
              />
            </div>
          </div>
        )}

        {/* 조회 실패와 동작 실패는 다른 사실. 하나만 고르면 삭제를 시도했는지 알 수 없음 */}
        {loadError !== null && <ErrorText message={loadError} />}
        {list.actionError !== null && <ErrorText message={list.actionError} />}
        {/* 고친 행이 정렬 자리가 바뀌어 지금 쪽에서 빠짐. 안내 없으면 저장 실패나 삭제로 오해 */}
        {shown !== undefined && list.movedAway(shown.items) && <NoticeText message={t.common.movedToOtherPage} />}

        {isPending && shown === undefined ? (
          <div className="flex flex-col gap-4">
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-12" />
            ))}
          </div>
        ) : shown === undefined ? null : shown.totalElements === 0 ? (
          // 보일 쪽이 없음은 조회 실패. 위 오류 문구만, "기록 없음"은 거짓
          // 개수는 전체로. 쪽만 비면(범위 밖 쪽을 고치는 중) 기록이 없는 게 아님
          <p className="text-caption text-muted-foreground">
            {powertrain === 'ELECTRIC' ? t.fuel.emptyElectric : t.fuel.empty}
          </p>
        ) : (
          <>
            <ul className="border-t border-border">
              {fold.rows.map((record, index) => {
                // 행의 문구는 에너지마다(주유량·연비 / 충전량·전비)
                const w = record.energy === 'ELECTRIC' ? t.charge.row : t.fuel
                const electric = record.energy === 'ELECTRIC'
                return (
                  <li key={record.id} className="border-b border-border">
                    {/* 좁은 화면은 두 줄 */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
                      <div className="flex min-w-0 basis-full flex-col gap-1 sm:basis-auto sm:flex-1">
                        <div className="flex items-baseline gap-2">
                          {/* 연비를 맨 앞에 */}
                          {record.efficiency === null ? (
                            // 연비가 없는 이유별 문구. 덜 채운 기준점 / 덜 채움 / 주유량 없음 / 기준점·첫 기록 / 앞이 덜 채움 / 직전과 같은 주행거리
                            <span className="text-caption text-muted-foreground">
                              {record.resetPoint && !record.fullTank ? (
                                // 덜 채운 기준점. 덜 채움 문구만 보이면 어디서 초기화했는지 목록에서 사라짐
                                <>
                                  {w.resetPoint}
                                  <span className="ml-1 text-muted-foreground">
                                    · {w.partial} {w.fromNextFull}
                                  </span>
                                </>
                              ) : !record.fullTank ? (
                                <>
                                  {w.partial}
                                  {/* 실제로 들어간 구간을 서버가 알림. 출발 전의 양·끊긴 구간은 어디에도 안 들어감 */}
                                  <span className="ml-1 text-muted-foreground">
                                    {record.litersUse === 'NEXT'
                                      ? w.partialMerged
                                      : record.litersUse === 'PREVIOUS'
                                        ? w.mergedIntoPrevious
                                        : w.noEfficiency}
                                  </span>
                                </>
                              ) : record.distance !== null && (electric ? record.kwh : record.liters) === null ? (
                                <>
                                  {w.noLiters}
                                  <span className="ml-1 text-muted-foreground">{w.noEfficiency}</span>
                                </>
                              ) : record.resetPoint || isFirstRecord(index) ? (
                                <>
                                  {record.resetPoint ? w.resetPoint : w.baseline}
                                  {/* 읽어야 하는 문구라 faint 미사용 */}
                                  <span className="ml-1 text-muted-foreground">{w.fromNext}</span>
                                </>
                              ) : record.distance !== null || record.efficiencyGap !== null ? (
                                // 연비가 빠진 이유를 서버가 알림 — 출발이 덜 채움 / 구간 안의 양을 모름. 직전과 같은 주행거리여도 이유가 우선
                                <>
                                  {record.efficiencyGap === 'LITERS_UNKNOWN' ? w.litersUnknown : w.afterPartial}
                                  <span className="ml-1 text-muted-foreground">{w.noEfficiency}</span>
                                </>
                              ) : (
                                // 직전 기록과 주행거리가 같아 구간 없음
                                <>
                                  {w.sameOdometer}
                                  <span className="ml-1 text-muted-foreground">
                                    {record.litersUse === 'PREVIOUS' ? w.mergedIntoPrevious : w.noEfficiency}
                                  </span>
                                </>
                              )}
                            </span>
                          ) : (
                            <span className="flex items-baseline gap-1.5">
                              <span className="text-figure tabular-nums text-strong">
                                {electric
                                  ? f.electricEfficiencyNumber(record.efficiency)
                                  : f.efficiencyNumber(record.efficiency)}
                                <span className="ml-1 text-caption font-normal text-muted-foreground">
                                  {electric ? f.electricEfficiencyUnit : f.efficiencyUnit}
                                </span>
                              </span>
                              {/* 불가능한 값. 숫자 유지 + 확인 필요 */}
                              {record.efficiencySuspicious && (
                                <span className="text-unit text-destructive">{w.suspicious}</span>
                              )}
                              {/* 기록 누락 구간. 잘못이 아닌 빈자리라 회색 */}
                              {record.missingRecordSuspected && (
                                <span className="text-unit text-muted-foreground">{w.missing}</span>
                              )}
                            </span>
                          )}
                        </div>
                        <span className="text-caption text-muted-foreground">
                          {f.date(record.fueledAt)} · {f.distance(record.odometer)}
                          {record.distance !== null && ` · +${f.distance(record.distance)}`}
                          <PhotoBadge count={photoCounts.get(record.id)} className="ml-2 align-[-0.15em]" />
                        </span>
                        {/* 주행거리순 목록에서 날짜가 거꾸로. 어느 쪽이 틀렸는지는 사용자만 앎 */}
                        {record.dateBeforePrevious && (
                          <span className="text-caption text-destructive">{t.fuel.dateBeforePrevious}</span>
                        )}
                        {record.memo !== null && record.memo !== '' && (
                          <span className="truncate text-caption text-muted-foreground">{record.memo}</span>
                        )}
                      </div>

                      {/* 폰에서는 왼쪽 줄로 내려와서 왼쪽 맞춤. 오른쪽 맞춤이면 행마다 시작 위치가 갈림 */}
                      <div className="flex flex-col items-start gap-1 tabular-nums sm:items-end">
                        {/* 안 적은 값은 줄째 생략 — 라벨 없는 — 는 무엇이 비었는지 말하지 못함 */}
                        {record.liters !== null && <span className="text-strong">{f.volume(record.liters)}</span>}
                        {record.fuelType !== null && (
                          <span className="text-caption text-muted-foreground">{t.fuel.fuelTypes[record.fuelType]}</span>
                        )}
                        {record.kwh !== null && <span className="text-strong">{f.energy(record.kwh)}</span>}
                        {record.totalCost !== null && (
                          <span className="text-caption text-muted-foreground">
                            {f.money(record.totalCost, record.currency)}
                          </span>
                        )}
                      </div>

                      <div className="ml-auto flex shrink-0 gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(event) => list.edit(record, event.currentTarget)}
                          disabled={isDeleting(record.id)}
                          aria-label={t.common.editOf(`${f.date(record.fueledAt)} ${f.distance(record.odometer)}`)}
                        >
                          {t.common.edit}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => list.handleDelete(record.id)}
                          disabled={isDeleting(record.id)}
                          // 삭제 중에는 보이는 글자 그대로. 이름을 덮어쓰면 삭제 중… 이 안 읽힘
                          aria-label={
                            isDeleting(record.id)
                              ? t.common.deleting
                              : t.common.deleteOf(`${f.date(record.fueledAt)} ${f.distance(record.odometer)}`)
                          }
                        >
                          <StableLabel
                            shown={isDeleting(record.id) ? t.common.deleting : t.common.delete}
                            widest={t.common.deleting}
                          />
                        </Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>

            {fold.foldable && <FoldButton folded={fold.folded} total={shown.totalElements} onToggle={toggleFold} />}

            {!fold.folded && (
              <Pagination
                page={shown.page}
                totalPages={shown.totalPages}
                hasNext={shown.hasNext}
                // 페이지 이동 시 수정 폼·에러 초기화
                onChange={changePage}
              />
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
