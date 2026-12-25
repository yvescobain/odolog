import { useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { unlinkKakao } from '@/features/auth/api/kakao'
import { Button } from '@/shared/ui/base/button'
import { Input } from '@/shared/ui/base/input'
import { Field } from '@/shared/ui/form/field'
import { FormActions } from '@/shared/ui/layout/page'
import { ErrorText } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { useFocusReturn } from '@/shared/lib/hooks/useFocusReturn'

/** 연결 끊기. 버튼 → 비밀번호 칸 */
export function KakaoUnlink({ onUnlinked }: { onUnlinked: () => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [failure, setFailure] = useState<{ caught: unknown } | null>(null)
  const [pending, setPending] = useState(false)
  const openButtonRef = useRef<HTMLButtonElement>(null)
  useFocusReturn(open, null, openButtonRef)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFailure(null)
    setPending(true)

    try {
      await unlinkKakao(password)
      onUnlinked()
    } catch (caught) {
      setFailure({ caught })
    } finally {
      setPending(false)
    }
  }

  if (!open) {
    return (
      <Button ref={openButtonRef} variant="destructive" size="sm" className="-ml-3.5 self-start" onClick={() => setOpen(true)}>
        {t.profile.kakao.unlink}
      </Button>
    )
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
      <Field label={t.password.current} htmlFor="kakao-unlink-password" hint={t.profile.kakao.unlinkHint}>
        <Input
          id="kakao-unlink-password"
          type="password"
          required
          autoFocus
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>

      {failure !== null && <ErrorText message={errorMessage(failure.caught, t, t.profile.kakao.unlinkFailed)} />}

      <FormActions>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? t.profile.kakao.unlinking : t.profile.kakao.unlink}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setOpen(false)
            setPassword('')
            setFailure(null)
          }}
        >
          {t.common.cancel}
        </Button>
      </FormActions>
    </form>
  )
}
