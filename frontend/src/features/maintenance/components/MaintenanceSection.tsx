import { useCallback, useImperativeHandle, useRef, useState } from 'react'
import type { Dispatch, Ref, SetStateAction } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { MaintenanceForm } from '@/features/maintenance/components/MaintenanceForm'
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
import type { MaintenancePreset } from '@/shared/lib/newMaintenance'
import { invalidateAfterMaintenance, queryKeys } from '@/shared/api/queryKeys'
import { deleteRecord, fetchRecords, fetchVehicleServiceTypes } from '@/features/maintenance/api/endpoints'
import { SERVICE_TYPES } from '@/features/maintenance/api/types'
import { serviceTypeName } from '@/features/maintenance/components/serviceTypeName'
import { controlClassName } from '@/shared/ui/form/control'
import { cn } from '@/shared/ui/cn'
import type { MaintenanceRecordResponse, TypeChoice } from '@/features/maintenance/api/types'
import { ALL_MAINTENANCE } from '@/features/maintenance/components/maintenanceView'
import type { MaintenanceView } from '@/features/maintenance/components/maintenanceView'
import { PhotoBadge } from '@/features/photos/components/PhotoBadge'
import { usePhotoCounts } from '@/features/photos/components/usePhotoCounts'

/** 차량 화면에서 새 기록 폼을 여는 손잡이. 고르고 온 종류가 있으면 그 종류로 */
export interface MaintenanceListHandle {
  openNew: (preset?: MaintenancePreset) => void
}

interface Props {
  vehicleId: string
  /** 새 기록 금액의 통화(차 주인의 설정). 없으면 내 통화 */
  currency?: string
  currentOdometer: number
  /** 페이지·필터. 부모가 쥐고 있어 다른 카드의 저장에도 열린 폼은 그대로 */
  view: MaintenanceView
  onViewChange: Dispatch<SetStateAction<MaintenanceView>>
  /** 이력 변경 시 부모에 알림. 차량 주행거리 409 문구 정리 */
  onChanged: () => void
  /** 차량 화면의 기록하기 버튼이 새 기록 폼을 열 때 */
  ref?: Ref<MaintenanceListHandle>
}

export function MaintenanceSection({ vehicleId, currency, currentOdometer, view, onViewChange, onChanged, ref }: Props) {
  const { t, f } = useI18n()
  const photoCounts = usePhotoCounts(vehicleId)
  const queryClient = useQueryClient()
  const { page, filter } = view

  const setPage = useCallback<Dispatch<SetStateAction<number>>>(
    (next) =>
      onViewChange((current) => ({
        ...current,
        page: typeof next === 'function' ? next(current.page) : next,
      })),
    [onViewChange],
  )

  // 쪽을 옮기는 동안만 직전 목록 유지. 필터가 바뀌면 다른 조건의 목록이 새 필터 이름 아래 보이지 않게 버림
  const { data, isPending, isPlaceholderData, isError, error: queryError, refetch } = useQuery({
    queryKey: queryKeys.maintenanceList(vehicleId, page, filter),
    queryFn: () => fetchRecords(vehicleId, page, filter),
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[5] === filter ? previous : undefined),
  })
  usePageInRange(data ?? null, setPage)
  // 거르기 목록에 만든 종류도(공유받은 차면 주인의 것). 못 읽으면 기본 종류만
  const { data: customTypes = [] } = useQuery({
    queryKey: queryKeys.vehicleServiceTypes(vehicleId),
    queryFn: () => fetchVehicleServiceTypes(vehicleId),
  })
  const filterName =
    filter === null
      ? ''
      : filter.startsWith('custom:')
        ? (customTypes.find((custom) => `custom:${custom.id}` === filter)?.name ?? '')
        : t.serviceTypes[filter as keyof typeof t.serviceTypes]

  const addButtonRef = useRef<HTMLButtonElement>(null)
  const list = useRecordList<MaintenanceRecordResponse>({
    setPage,
    remove: (recordId) => deleteRecord(vehicleId, recordId),
    confirmMessage: t.maintenance.deleteConfirm,
    failedMessage: t.maintenance.deleteFailed,
    afterChange: () => {
      onChanged()
      return invalidateAfterMaintenance(queryClient, vehicleId)
    },
    addButtonRef,
  })
  const { editing, setEditing, isDeleting } = list
  const [preset, setPreset] = useState<MaintenancePreset | null>(null)

  function openNew(chosen: MaintenancePreset | null) {
    setPreset(chosen)
    list.openNew()
  }

  // 다른 기록을 고치는 중이면 그 폼을 지키고 열지 않음
  useImperativeHandle(ref, () => ({
    openNew: (chosen) => {
      if (editing === 'closed') openNew(chosen ?? null)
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
    scope: filter,
  })

  // 종류를 골라 찾는 중이면 접지 않음
  const fold = useFoldedRows({
    items: shown === undefined ? undefined : list.visible(shown.items),
    total: shown?.totalElements ?? 0,
    enabled: filter === null,
  })

  /** 뒤쪽 장에서 접으면 첫 장으로. 접은 목록은 늘 최근 기록 */
  function toggleFold() {
    if (!fold.folded && shown !== undefined && shown.page > 0) changePage(() => 0)
    fold.toggle()
  }

  // 변수로 받아 타입 좁히기
  const loadError = error !== null ? errorMessage(error, t, t.maintenance.loadFailed) : null

  /**
   * 방금 저장한 종류
   * 필터 밖 종류로 저장했으면 필터 해제. 저장 실패로 오해해 중복 등록하는 문제 방지
   */
  function handleSaved(savedType: TypeChoice, created: boolean) {
    if (filter !== null && filter !== savedType) {
      onViewChange(ALL_MAINTENANCE)
    }
    fold.watch(created || typeof editing === 'string' ? null : editing.id)
    void list.saved(created)
  }

  return (
    <Card>
      {/* 좁은 화면은 줄바꿈으로 접기 */}
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-y-3">
        <CardTitle className="min-w-0">{t.maintenance.title}</CardTitle>
        {editing === 'closed' && (
          // max-w-full + select min-w-0: 좁으면 select 가 가장 긴 종류 이름 폭을 포기
          <div className="flex max-w-full min-w-0 items-center gap-2">
            {/* 네이티브 select. 키보드·스크린리더 기본 지원 */}
            <select
              aria-label={t.maintenance.filterLabel}
              // cn 으로 충돌 클래스 정리(h-8·w-auto 우선)
              // md 부터 13px, 모바일은 16px(iOS 확대 방지)
              className={cn(controlClassName, 'h-8 w-auto min-w-0 md:text-caption')}
              value={filter ?? ''}
              // 필터 변경 시 첫 페이지로
              onChange={(event) =>
                onViewChange({
                  page: 0,
                  filter: event.target.value === '' ? null : (event.target.value as TypeChoice),
                })
              }
            >
              <option value="">{t.maintenance.allTypes}</option>
              {SERVICE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t.serviceTypes[type]}
                </option>
              ))}
              {customTypes.map((custom) => (
                <option key={custom.id} value={`custom:${custom.id}`}>
                  {custom.name}
                </option>
              ))}
              {/* 지운 종류로 거르던 중이면 그 값이 select 에서 사라지지 않게 */}
              {filter !== null && filter.startsWith('custom:') && filterName === '' && (
                <option value={filter}>{t.maintenance.customGroup}</option>
              )}
            </select>

            <Button ref={addButtonRef} size="sm" variant="secondary" onClick={() => openNew(null)}>
              {t.maintenance.add}
            </Button>
          </div>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        {editing !== 'closed' && (
          // 펼침 연출(폼 지연). 닫을 때는 없음
          <div className="form-open">
            <div>
              {/* key 필수. 폼이 열린 채 다른 행을 고르면 이전 입력이 새 기록에 덮어써짐 */}
              <MaintenanceForm
                key={editing === 'new' ? 'new' : editing.id}
                vehicleId={vehicleId}
                currency={currency}
                record={editing === 'new' ? null : editing}
                preset={preset}
                defaultOdometer={currentOdometer}
                onSaved={(type) => handleSaved(type, editing === 'new')}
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
          <div className="flex flex-col gap-5">
            {[0, 1].map((row) => (
              <Skeleton key={row} className="h-12" />
            ))}
          </div>
        ) : shown === undefined ? null : shown.totalElements === 0 ? (
          // 보일 쪽이 없음은 조회 실패(위 오류 문구만). 필터 결과가 비었을 때는 별도 문구
          <p className="py-4 text-caption text-muted-foreground">
            {filter === null
              ? t.maintenance.empty
              : t.maintenance.emptyFiltered(filterName)}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {fold.rows.map((record) => (
              // 호버 시 버튼 진하게. 터치 대비 완전히 숨기지 않음
              <li
                key={record.id}
                className="group flex flex-wrap items-start gap-x-4 gap-y-3 py-5 first:pt-0 last:pb-0 sm:flex-nowrap sm:gap-6"
              >
                {/* flex-1 + min-w-0: 긴 메모의 숫자 열 밀림 방지 */}
                {/* basis-full: 좁은 화면에서 첫 줄 전체 */}
                <div className="flex min-w-0 flex-1 basis-full flex-col gap-1 sm:basis-auto">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-body font-medium tracking-[-0.01em] text-strong">
                      {serviceTypeName(t, record.type, record.customTypeName)}
                    </span>
                    <span className="text-caption tabular-nums text-muted-foreground">
                      {f.date(record.serviceDate)}
                    </span>
                    <PhotoBadge count={photoCounts.get(record.id)} />
                  </div>

                  {record.description !== null && record.description !== '' && (
                    <p className="text-caption leading-relaxed text-muted-foreground">
                      {record.description}
                    </p>
                  )}
                </div>

                {/* 수치는 오른쪽 정렬 열. 모르고 비운 값은 줄째 생략 — 라벨 없는 — 는 무엇이 비었는지 말하지 못함 */}
                {(record.serviceOdometer !== null || record.cost !== null) && (
                  <div className="shrink-0 sm:text-right">
                    {record.serviceOdometer !== null && (
                      <p className="text-body tabular-nums text-strong">
                        {f.distance(record.serviceOdometer)}
                      </p>
                    )}
                    {record.cost !== null && (
                      <p className="text-caption tabular-nums text-muted-foreground">
                        {f.money(record.cost, record.currency)}
                      </p>
                    )}
                  </div>
                )}

                {/* 터치 기기에서는 항상 진하게 */}
                <div className="ml-auto flex shrink-0 gap-0.5">
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={isDeleting(record.id)}
                    onClick={(event) => list.edit(record, event.currentTarget)}
                    aria-label={t.common.editOf(`${serviceTypeName(t, record.type, record.customTypeName)} ${f.date(record.serviceDate)}`)}
                  >
                    {t.common.edit}
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={isDeleting(record.id)}
                    onClick={() => list.handleDelete(record.id)}
                    // 삭제 중에는 보이는 글자 그대로. 이름을 덮어쓰면 삭제 중… 이 안 읽힘
                    aria-label={isDeleting(record.id) ? t.common.deleting : t.common.deleteOf(`${serviceTypeName(t, record.type, record.customTypeName)} ${f.date(record.serviceDate)}`)}
                  >
                    <StableLabel shown={isDeleting(record.id) ? t.common.deleting : t.common.delete} widest={t.common.deleting} />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {fold.foldable && <FoldButton folded={fold.folded} total={shown?.totalElements ?? 0} onToggle={toggleFold} />}

        {shown !== undefined && !fold.folded && (
          <Pagination
            page={shown.page}
            totalPages={shown.totalPages}
            hasNext={shown.hasNext}
            // 페이지 이동 시 수정 폼·에러 초기화
            onChange={changePage}
          />
        )}
      </CardContent>
    </Card>
  )
}
