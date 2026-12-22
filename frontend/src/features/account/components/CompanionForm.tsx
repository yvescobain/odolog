import { useState } from 'react'
import type { FormEvent } from 'react'

import { updateProfile } from '@/features/account/api/endpoints'
import type { UserResponse } from '@/features/auth/api/types'
import { useAuth } from '@/features/auth/context/AuthContext'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { ErrorText } from '@/shared/ui/state'
import { Companion } from '@/shared/ui/companion'
import { companionLook } from '@/shared/ui/companion-look'
import type { CompanionLook } from '@/shared/ui/companion-look'
import { CompanionPicker } from '@/shared/ui/companion-picker'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'

/** 캐릭터 꾸미기. 고르는 대로 미리 보이고, 저장해야 홈에 반영 */
export function CompanionForm({ user }: { user: UserResponse }) {
  const { replaceUser } = useAuth()
  const { t } = useI18n()
  const saved = companionLook(user.companionShape, user.companionColor)
  const [look, setLook] = useState<CompanionLook>(saved)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<{ caught: unknown } | null>(null)
  const words = t.profile.companion
  const changed = look.shape !== saved.shape || look.color !== saved.color

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setFailure(null)
    try {
      replaceUser(await updateProfile({ companionShape: look.shape, companionColor: look.color }))
    } catch (caught) {
      setFailure({ caught })
    } finally {
      setPending(false)
    }
  }

  return (
    <Card>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-7">
          <div className="flex h-36 items-center justify-center rounded-xl border border-border bg-background">
            {look.shape === 'NONE' ? (
              <p className="text-caption text-muted-foreground">{words.hidden}</p>
            ) : (
              <Companion mood="awake" size={96} look={look} />
            )}
          </div>

          <CompanionPicker look={look} onChange={setLook} hideable />

          {failure !== null && <ErrorText message={errorMessage(failure.caught, t, words.failed)} />}

          <div>
            <Button type="submit" variant="secondary" disabled={pending || !changed}>
              {pending ? t.common.saving : t.common.save}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
