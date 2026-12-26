import { useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { unlinkSocial } from '@/features/auth/api/social'
import type { SocialProvider } from '@/features/auth/socialProvider'
import { Button } from '@/shared/ui/base/button'
import { Input } from '@/shared/ui/base/input'
import { Field } from '@/shared/ui/form/field'
import { FormActions } from '@/shared/ui/layout/page'
import { ErrorText } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { useFocusReturn } from '@/shared/lib/hooks/useFocusReturn'

/** 연결 끊기. 버튼 → 비밀번호 칸 */
export function SocialUnlink({ provider, onUnlinked }: { provider: SocialProvider; onUnlinked: () => void }) {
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
      await unlinkSocial(provider, password)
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
        {t.social.unlink}
      </Button>
    )
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
      <Field label={t.password.current} htmlFor={`${provider}-unlink-password`} hint={t.social.unlinkHint}>
        <Input
          id={`${provider}-unlink-password`}
          type="password"
          required
          autoFocus
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>

      {failure !== null && <ErrorText message={errorMessage(failure.caught, t, t.social[provider].unlinkFailed)} />}

      <FormActions>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? t.social.unlinking : t.social.unlink}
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
