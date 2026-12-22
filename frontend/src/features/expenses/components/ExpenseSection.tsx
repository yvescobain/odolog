import { useImperativeHandle, useRef, useState } from 'react'
import type { Ref } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'

import { ExpenseForm } from '@/features/expenses/components/ExpenseForm'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/base/card'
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
import { invalidateAfterExpense, queryKeys } from '@/shared/api/queryKeys'
import { deleteExpense, fetchExpenses } from '@/features/expenses/api/endpoints'
import type { ExpenseResponse } from '@/features/expenses/api/types'
import { PhotoBadge } from '@/features/photos/components/PhotoBadge'
import { usePhotoCounts } from '@/features/photos/components/usePhotoCounts'

interface Props {
  vehicleId: string
  /** 새 기록 금액의 통화(차 주인의 설정). 없으면 내 통화 */
  currency?: string
  /** 차량 화면의 기록하기 버튼이 새 기록 폼을 열 때 */
  ref?: Ref<RecordListHandle>
}

/** 정비·주유 밖의 지출(보험·세금·주차 등). 주행거리와 무관해 차량 값을 건드리지 않음 */
export function ExpenseSection({ vehicleId, currency, ref }: Props) {
  const { t, f } = useI18n()
  const photoCounts = usePhotoCounts(vehicleId)
  const queryClient = useQueryClient()
  const [page, setPage] = useState(0)

  const { data, isPending, isPlaceholderData, isError, error: queryError, refetch } = useQuery({
    queryKey: queryKeys.expenseList(vehicleId, page),
    queryFn: () => fetchExpenses(vehicleId, page),
    placeholderData: keepPreviousData,
  })
  usePageInRange(data ?? null, setPage)

  const addButtonRef = useRef<HTMLButtonElement>(null)
  const list = useRecordList<ExpenseResponse>({
    setPage,
    remove: (expenseId) => deleteExpense(vehicleId, expenseId),
    confirmMessage: t.expenses.deleteConfirm,
    failedMessage: t.expenses.deleteFailed,
    afterChange: () => invalidateAfterExpense(queryClient, vehicleId),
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

  const fold = useFoldedRows({
    items: shown === undefined ? undefined : list.visible(shown.items),
    total: shown?.totalElements ?? 0,
  })

  /** 뒤쪽 장에서 접으면 첫 장으로. 접은 목록은 늘 최근 기록 */
  function toggleFold() {
    if (!fold.folded && shown !== undefined && shown.page > 0) changePage(() => 0)
    fold.toggle()
  }

  const loadError = error !== null ? errorMessage(error, t, t.expenses.loadFailed) : null

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle>{t.expenses.title}</CardTitle>
          <CardDescription>{t.expenses.description}</CardDescription>
        </div>
        {editing === 'closed' && (
          <Button ref={addButtonRef} size="sm" variant="secondary" onClick={list.openNew}>
            {t.expenses.add}
          </Button>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        {editing !== 'closed' && (
          <div className="form-open">
            <div>
              {/* key 필수. 폼이 열린 채 다른 행을 고르면 이전 입력이 새 기록에 덮어써짐 */}
              <ExpenseForm
                key={editing === 'new' ? 'new' : editing.id}
                vehicleId={vehicleId}
                currency={currency}
                record={editing === 'new' ? null : editing}
                onSaved={() => {
                  fold.watch(editing === 'new' ? null : editing.id)
                  void list.saved(editing === 'new')
                }}
                onCancel={() => setEditing('closed')}
              />
            </div>
          </div>
        )}

        {loadError !== null && <ErrorText message={loadError} />}
        {list.actionError !== null && <ErrorText message={list.actionError} />}
        {shown !== undefined && list.movedAway(shown.items) && <NoticeText message={t.common.movedToOtherPage} />}

        {isPending && shown === undefined ? (
          <div className="flex flex-col gap-5">
            {[0, 1].map((row) => (
              <Skeleton key={row} className="h-12" />
            ))}
          </div>
        ) : shown === undefined ? null : shown.totalElements === 0 ? (
          <p className="py-4 text-caption text-muted-foreground">{t.expenses.empty}</p>
        ) : (
          <ul className="divide-y divide-border">
            {fold.rows.map((expense) => {
              const name = `${t.expenseCategories[expense.category]} ${f.date(expense.expenseDate)}`
              return (
                <li
                  key={expense.id}
                  className="group flex flex-wrap items-start gap-x-4 gap-y-3 py-5 first:pt-0 last:pb-0 sm:flex-nowrap sm:gap-6"
                >
                  <div className="flex min-w-0 flex-1 basis-full flex-col gap-1 sm:basis-auto">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-body font-medium tracking-[-0.01em] text-strong">
                        {t.expenseCategories[expense.category]}
                      </span>
                      <span className="text-caption tabular-nums text-muted-foreground">
                        {f.date(expense.expenseDate)}
                      </span>
                      <PhotoBadge count={photoCounts.get(expense.id)} />
                    </div>
                    {expense.memo !== null && expense.memo !== '' && (
                      <p className="text-caption leading-relaxed text-muted-foreground">{expense.memo}</p>
                    )}
                  </div>

                  <p className="shrink-0 text-body tabular-nums text-strong sm:text-right">
                    {f.money(expense.amount, expense.currency)}
                  </p>

                  {/* 터치 기기에서는 항상 진하게 */}
                  <div className="ml-auto flex shrink-0 gap-0.5">
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={isDeleting(expense.id)}
                      onClick={(event) => list.edit(expense, event.currentTarget)}
                      aria-label={t.common.editOf(name)}
                    >
                      {t.common.edit}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={isDeleting(expense.id)}
                      onClick={() => list.handleDelete(expense.id)}
                      aria-label={isDeleting(expense.id) ? t.common.deleting : t.common.deleteOf(name)}
                    >
                      <StableLabel shown={isDeleting(expense.id) ? t.common.deleting : t.common.delete} widest={t.common.deleting} />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        {fold.foldable && <FoldButton folded={fold.folded} total={shown?.totalElements ?? 0} onToggle={toggleFold} />}

        {shown !== undefined && !fold.folded && (
          <Pagination page={shown.page} totalPages={shown.totalPages} hasNext={shown.hasNext} onChange={changePage} />
        )}
      </CardContent>
    </Card>
  )
}
