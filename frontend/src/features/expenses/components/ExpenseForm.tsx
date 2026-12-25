import { useState } from 'react'
import type { FormEvent } from 'react'

import { Button } from '@/shared/ui/base/button'
import { Field } from '@/shared/ui/form/field'
import { Input } from '@/shared/ui/base/input'
import { DateInput } from '@/shared/ui/form/date-input'
import { Textarea } from '@/shared/ui/base/textarea'
import { controlClassName } from '@/shared/ui/form/control'
import { FormActions } from '@/shared/ui/layout/page'
import { ErrorText } from '@/shared/ui/state'
import { useSaveKeys } from '@/shared/lib/hooks/useSaveKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { todayString } from '@/shared/lib/format'
import { MAX_MEMO_LENGTH } from '@/shared/lib/limits'
import { fromMinor, inputStep, maxMajor, toMinor } from '@/shared/lib/money'
import { registerExpense, updateExpense } from '@/features/expenses/api/endpoints'
import { EXPENSE_CATEGORIES } from '@/features/expenses/api/types'
import type { ExpenseCategory, ExpenseResponse } from '@/features/expenses/api/types'
import { RecordPhotos } from '@/features/photos/components/RecordPhotos'

/** 등록·수정 겸용. record 가 null 이면 등록 */
export function ExpenseForm({
  vehicleId,
  currency: vehicleCurrency,
  record,
  onSaved,
  onCancel,
}: {
  vehicleId: string
  /** 새 기록 금액의 통화(차 주인의 설정). 없으면 내 통화 */
  currency?: string
  record: ExpenseResponse | null
  onSaved: () => void
  onCancel: () => void
}) {
  const { t, timeZone, currency: userCurrency } = useI18n()
  const { keyFor, saved } = useSaveKeys()

  // 수정은 기록의 통화 그대로(서버도 바꾸지 않음), 등록은 차 주인의 통화
  const currency = record?.currency ?? vehicleCurrency ?? userCurrency
  // 손대지 않은 금액 칸은 저장값 그대로. 다시 환산하면 소수 통화에서 1 어긋날 수 있음
  const initialAmount = record === null ? '' : String(fromMinor(record.amount, currency))

  const [category, setCategory] = useState<ExpenseCategory>(record?.category ?? 'INSURANCE')
  const [expenseDate, setExpenseDate] = useState(record?.expenseDate ?? todayString(timeZone))
  const [amount, setAmount] = useState(initialAmount)
  const [memo, setMemo] = useState(record?.memo ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const amountMinor =
      record !== null && amount === initialAmount ? record.amount : toMinor(Number(amount), currency)
    setPending(true)

    try {
      if (record === null) {
        const request = {
          category,
          amount: amountMinor,
          expenseDate,
          memo: memo === '' ? undefined : memo,
        }
        await registerExpense(vehicleId, request, keyFor(request))
        saved(request)
      } else {
        // 바뀐 칸만
        const request = {
          category: category === record.category ? undefined : category,
          amount: amountMinor === record.amount ? undefined : amountMinor,
          expenseDate: expenseDate === record.expenseDate ? undefined : expenseDate,
          memo: memo === (record.memo ?? '') ? undefined : memo,
        }
        if (Object.values(request).every((value) => value === undefined)) {
          onCancel()
          return
        }
        await updateExpense(vehicleId, record.id, request)
      }
      onSaved()
    } catch (caught) {
      setError(errorMessage(caught, t, t.expenses.form.failed))
      setPending(false)
    }
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.expenses.form.category} htmlFor="expense-category">
          {/* 네이티브 select. 키보드·스크린리더 기본 지원 */}
          <select
            id="expense-category"
            className={controlClassName}
            value={category}
            onChange={(event) => setCategory(event.target.value as ExpenseCategory)}
          >
            {EXPENSE_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t.expenseCategories[value]}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t.expenses.form.date} htmlFor="expense-date">
          <DateInput id="expense-date" required value={expenseDate} onChange={setExpenseDate} />
        </Field>
      </div>

      <Field label={t.expenses.form.amount(currency)} htmlFor="expense-amount">
        <Input
          id="expense-amount"
          type="number"
          // 금액에 첫 포커스. 종류는 대개 처음 값 그대로
          autoFocus
          required
          min={0}
          max={maxMajor(currency)}
          step={inputStep(currency)}
          className="tabular-nums"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </Field>

      <Field label={t.expenses.form.memo} htmlFor="expense-memo" hint={t.common.optional}>
        <Textarea
          id="expense-memo"
          rows={2}
          maxLength={MAX_MEMO_LENGTH}
          placeholder={t.expenses.form.memoPlaceholder}
          value={memo}
          onChange={(event) => setMemo(event.target.value)}
        />
      </Field>

      {/* 사진은 기록 id 가 있어야 붙음. 등록 폼에서는 안내만 */}
      {record === null ? (
        <p className="text-caption text-muted-foreground">{t.photos.afterSave}</p>
      ) : (
        <RecordPhotos vehicleId={vehicleId} target="expenses" recordId={record.id} />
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
