import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { RenewalForm } from '@/features/renewals/components/RenewalForm'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { ErrorText, Skeleton, StableLabel } from '@/shared/ui/state'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { useFocusReturn } from '@/shared/lib/hooks/useFocusReturn'
import { queryKeys } from '@/shared/api/queryKeys'
import { completeRenewal, deleteRenewal, fetchRenewals } from '@/features/renewals/api/endpoints'
import type { RenewalResponse } from '@/features/renewals/api/types'
import { describeRemaining, renewalName } from '@/features/renewals/components/renewalText'

type Editing = 'closed' | 'new' | RenewalResponse

/** 날짜로 돌아오는 일. 판정(지남·곧)과 남은 날은 서버 */
export function RenewalCard({ vehicleId }: { vehicleId: string }) {
  const i18n = useI18n()
  const { t, f } = i18n
  const dialog = useDialog()
  const queryClient = useQueryClient()
  const { data, isPending, error } = useQuery({
    queryKey: queryKeys.renewals(vehicleId),
    queryFn: () => fetchRenewals(vehicleId),
  })

  const [editing, setEditing] = useState<Editing>('closed')
  // 했음·지우기 중인 행. 두 번 누름 방지
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [opener, setOpener] = useState<HTMLElement | null>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  useFocusReturn(editing !== 'closed', opener, addButtonRef)

  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.renewals(vehicleId) })

  async function run(renewal: RenewalResponse, action: () => Promise<unknown>, failed: string) {
    setActionError(null)
    setBusy(renewal.id)
    try {
      await action()
      // 지운 행의 수정 폼은 닫음
      if (editing !== 'closed' && editing !== 'new' && editing.id === renewal.id) setEditing('closed')
      await refresh()
    } catch (caught) {
      setActionError(errorMessage(caught, t, failed))
      // 다른 곳에서 먼저 처리됐으면(409) 지금 마감일을 보여 줌
      void refresh()
    } finally {
      setBusy(null)
    }
  }

  async function handleComplete(renewal: RenewalResponse) {
    // 한 번뿐인 일은 사라지므로 먼저 묻음
    if (renewal.repeatMonths === null && !(await dialog.confirm(t.renewals.completeOnceConfirm, { confirmLabel: t.renewals.complete }))) {
      return
    }
    await run(renewal, () => completeRenewal(vehicleId, renewal.id, renewal.dueDate), t.renewals.completeFailed)
  }

  async function handleDelete(renewal: RenewalResponse) {
    if (!(await dialog.confirm(t.renewals.deleteConfirm, { confirmLabel: t.common.delete, destructive: true }))) {
      return
    }
    await run(renewal, () => deleteRenewal(vehicleId, renewal.id), t.renewals.deleteFailed)
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle>{t.renewals.title}</CardTitle>
          <CardDescription>{t.renewals.description}</CardDescription>
        </div>
        {editing === 'closed' && (
          <Button
            ref={addButtonRef}
            size="sm"
            variant="secondary"
            onClick={(event) => {
              setOpener(event.currentTarget)
              setEditing('new')
            }}
          >
            {t.renewals.add}
          </Button>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        {editing !== 'closed' && (
          <div className="form-open">
            <div>
              {/* key 필수. 다른 행을 고르면 앞 입력이 새 행에 덮어써짐 */}
              <RenewalForm
                key={editing === 'new' ? 'new' : editing.id}
                vehicleId={vehicleId}
                renewal={editing === 'new' ? null : editing}
                onSaved={() => {
                  setEditing('closed')
                  void refresh()
                }}
                onCancel={() => setEditing('closed')}
              />
            </div>
          </div>
        )}

        {error !== null && <ErrorText message={errorMessage(error, t, t.renewals.loadFailed)} />}
        {actionError !== null && <ErrorText message={actionError} />}

        {isPending ? (
          <div className="flex flex-col gap-5">
            {[0, 1].map((row) => (
              <Skeleton key={row} className="h-10" />
            ))}
          </div>
        ) : data === undefined ? null : data.length === 0 ? (
          <p className="py-4 text-caption leading-relaxed text-muted-foreground">{t.renewals.empty}</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.map((renewal) => {
              const name = renewalName(renewal, i18n)
              return (
                <li
                  key={renewal.id}
                  className="group flex flex-wrap items-start gap-x-4 gap-y-3 py-5 first:pt-0 last:pb-0 sm:flex-nowrap sm:gap-6"
                >
                  <div className="flex min-w-0 flex-1 basis-full flex-col gap-1 sm:basis-auto">
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="text-body font-medium tracking-[-0.01em] text-strong">{name}</span>
                      {/* 정비 카드와 같은 배지. 빨강 대신 테두리 */}
                      {renewal.overdue && (
                        <span className="shrink-0 rounded-full border border-strong/30 px-2 py-0.5 text-unit font-medium text-strong">
                          {t.maintenance.next.overdue}
                        </span>
                      )}
                      {renewal.dueSoon && (
                        <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-unit text-muted-foreground">
                          {t.maintenance.next.dueSoon}
                        </span>
                      )}
                    </span>
                    <span className="text-caption tabular-nums text-muted-foreground">
                      {t.renewals.due(f.date(renewal.dueDate))} ·{' '}
                      {renewal.repeatMonths === null ? t.renewals.once : t.renewals.every(f.count(renewal.repeatMonths))}
                    </span>
                  </div>

                  <p
                    className={`shrink-0 text-caption tabular-nums sm:text-right ${
                      renewal.overdue ? 'font-medium text-strong' : 'text-foreground'
                    }`}
                  >
                    {describeRemaining(renewal.remainingDays, i18n)}
                  </p>

                  <div className="ml-auto flex shrink-0 gap-0.5">
                    <Button
                      size="xs"
                      variant="secondary"
                      disabled={busy === renewal.id}
                      onClick={() => void handleComplete(renewal)}
                      aria-label={t.renewals.completeOf(name)}
                    >
                      <StableLabel
                        shown={busy === renewal.id ? t.renewals.completing : t.renewals.complete}
                        widest={t.renewals.completing}
                      />
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={busy === renewal.id}
                      onClick={(event) => {
                        setOpener(event.currentTarget)
                        setEditing(renewal)
                      }}
                      aria-label={t.common.editOf(name)}
                    >
                      {t.common.edit}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={busy === renewal.id}
                      onClick={() => void handleDelete(renewal)}
                      aria-label={t.common.deleteOf(name)}
                    >
                      {t.common.delete}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

