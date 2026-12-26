import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router'

import { AgreementLine } from '@/features/auth/components/AgreementLine'
import type { SocialProvider } from '@/features/auth/socialProvider'
import { useAuth } from '@/features/auth/context/AuthContext'
import { ApiError } from '@/shared/api/client'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { useI18n } from '@/shared/i18n/I18nContext'
import { MAX_NICKNAME_LENGTH } from '@/shared/lib/limits'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { Input } from '@/shared/ui/base/input'
import { clearDraftLook, readDraftLook } from '@/shared/ui/companion-look'
import { Field } from '@/shared/ui/form/field'
import { FormActions, Page } from '@/shared/ui/layout/page'
import { ErrorText, LoadingText } from '@/shared/ui/state'

/** 외부 로그인으로 처음 온 사람. 닉네임만 정하면 계정이 생기고 그대로 로그인 */
export function SocialSignUpPage({ provider }: { provider: SocialProvider }) {
  const { user, loading, completeSocialSignUp } = useAuth()
  // 설정은 메일 가입과 같이 지금 화면의 값
  const { t, language, timeZone, currency, unitSystem } = useI18n()
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // 그쪽 확인이 만료됨(10분). 다시 낼 수 없어 처음부터 안내
  const [expired, setExpired] = useState(false)

  if (loading) {
    return <LoadingText className="justify-center py-24" />
  }

  // 가입을 마치면 로그인 화면이 떠나기 전 자리로 보내 줌
  if (user !== null) {
    return <Navigate to="/login" replace />
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setPending(true)

    try {
      const draft = readDraftLook()
      await completeSocialSignUp(provider, {
        nickname, language, timeZone, currency, unitSystem,
        ...(draft !== null && { companionShape: draft.shape, companionColor: draft.color }),
      })
      clearDraftLook()
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'SIGNUP_LINK_INVALID') {
        setExpired(true)
      } else {
        setError(errorMessage(caught, t, t.signUpComplete.failed))
      }
      setPending(false)
    }
  }

  if (expired) {
    return (
      <Page title={t.social.signUpTitle}>
        <Card>
          <CardContent className="flex flex-col gap-4">
            <ErrorText message={t.social[provider].expired} />
            <FormActions>
              <Button render={<Link to="/login" />}>{t.social.again}</Button>
            </FormActions>
          </CardContent>
        </Card>
      </Page>
    )
  }

  return (
    <Page title={t.social.signUpTitle} description={t.social.signUpDescription}>
      <Card>
        <CardContent>
          <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
            <Field label={t.common.nickname} htmlFor="nickname" hint={t.social.passwordHint}>
              <Input
                id="nickname"
                required
                autoFocus
                maxLength={MAX_NICKNAME_LENGTH}
                autoComplete="nickname"
                value={nickname}
                onChange={(event) => setNickname(event.target.value)}
              />
            </Field>

            {error !== null && <ErrorText message={error} />}

            <FormActions>
              <Button type="submit" disabled={pending}>
                {pending ? t.signUpComplete.submitting : t.signUpComplete.submit}
              </Button>
            </FormActions>

            <AgreementLine />
          </form>
        </CardContent>
      </Card>
    </Page>
  )
}
