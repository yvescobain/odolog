import { useState } from 'react'

import { requestPasswordReset } from '@/features/auth/api/endpoints'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { FormActions } from '@/shared/ui/layout/page'
import { ErrorText, NoticeText } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'

/** 카카오로만 가입한 계정. 재설정 메일로 첫 비밀번호를 정함 */
export function SetPasswordCard({ email }: { email: string }) {
  const { t } = useI18n()
  const [sent, setSent] = useState(false)
  const [failure, setFailure] = useState<{ caught: unknown } | null>(null)
  const [pending, setPending] = useState(false)

  async function handleClick() {
    setSent(false)
    setFailure(null)
    setPending(true)

    try {
      await requestPasswordReset({ email })
      setSent(true)
    } catch (caught) {
      setFailure({ caught })
    } finally {
      setPending(false)
    }
  }

  return (
    <Card>
      <CardContent>
        <div className="flex flex-col gap-5">
          <p className="text-body">{t.profile.setPassword.note}</p>
          <p className="text-caption text-muted-foreground">{t.profile.setPassword.after}</p>

          {sent && <NoticeText message={t.profile.setPassword.sent(email)} />}
          {failure !== null && <ErrorText message={errorMessage(failure.caught, t, t.forgotPassword.failed)} />}

          <FormActions>
            <Button type="button" disabled={pending} onClick={() => void handleClick()}>
              {pending ? t.forgotPassword.submitting : t.profile.setPassword.submit}
            </Button>
          </FormActions>
        </div>
      </CardContent>
    </Card>
  )
}

/** 비밀번호를 묻는 폼 자리. 넣을 비밀번호가 없는 사람에게 */
export function PasswordNeeded() {
  const { t } = useI18n()
  return (
    <Card>
      <CardContent>
        <p className="text-caption text-muted-foreground">{t.profile.setPassword.needed}</p>
      </CardContent>
    </Card>
  )
}
