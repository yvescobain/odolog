import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'

import { useAuth } from '@/features/auth/context/AuthContext'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { ApiError } from '@/shared/api/client'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { Input } from '@/shared/ui/base/input'
import { ErrorText } from '@/shared/ui/state'
import { Field } from '@/shared/ui/form/field'
import { clearDraftLook, readDraftLook } from '@/shared/ui/companion-look'
import { FormActions, Page } from '@/shared/ui/layout/page'
import { MAX_NICKNAME_LENGTH, MAX_PASSWORD_BYTES, passwordHint } from '@/shared/lib/limits'

/** 메일 링크로 들어와 비밀번호·닉네임을 정하면 계정이 생기고 그대로 로그인 */
export function SignUpCompletePage() {
  const { completeSignUp } = useAuth()
  // 로그인 전 화면이 쓰던 설정 그대로. 추정 못 한 값의 대비책까지 같아야 가입 뒤 단위·통화가 안 바뀜
  const { t, language, timeZone, currency, unitSystem } = useI18n()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  // 주소의 토큰은 읽자마자 history.state 로 옮김. 주소창에 남지 않고 새로고침에는 남게
  const [token] = useState(
    () => params.get('token') ?? (location.state as { token?: string } | null)?.token ?? null,
  )

  useEffect(() => {
    if (params.has('token')) {
      navigate(location.pathname, { replace: true, state: { token } })
    }
  }, [params, token, location.pathname, navigate])

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // 만료·사용된 링크. 폼을 다시 내도 소용없어 다시 가입으로 안내
  const [linkError, setLinkError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    // 확인란은 전송하지 않음. 잘못 치면 첫 로그인부터 재설정 메일이 필요해서
    if (password !== confirmPassword) {
      setError(t.signUpComplete.passwordMismatch)
      return
    }

    setPending(true)

    try {
      // 설정은 입력칸 없이 지금 화면의 값
      // 캐릭터는 소개 화면에서 만졌을 때만. 다른 기기에서 링크를 열었으면 없음
      const draft = readDraftLook()
      await completeSignUp({
        token: token ?? '', password, nickname, language, timeZone, currency, unitSystem,
        ...(draft !== null && { companionShape: draft.shape, companionColor: draft.color }),
      })
      clearDraftLook()
      navigate('/vehicles', { replace: true })
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'SIGNUP_LINK_INVALID') {
        setLinkError(errorMessage(caught, t, t.signUpComplete.invalidLink))
      } else {
        // 400 = 검증 실패, 409 = 그 사이 다른 링크로 가입을 마친 주소
        setError(errorMessage(caught, t, t.signUpComplete.failed))
      }
      setPending(false)
    }
  }

  // 토큰 없이 직접 들어왔거나, 보낸 뒤 만료·사용된 링크로 판명
  if (token === null || token === '' || linkError !== null) {
    return (
      <Page title={t.signUpComplete.title} description={t.signUpComplete.noTokenDescription}>
        <Card>
          <CardContent className="flex flex-col gap-4">
            <ErrorText message={linkError ?? t.signUpComplete.invalidLink} />
            <p className="text-caption leading-relaxed text-muted-foreground">
              {t.signUpComplete.invalidLinkDetail}
            </p>
            <FormActions>
              <Button render={<Link to="/signup" />}>{t.signUpComplete.signUpAgain}</Button>
            </FormActions>
          </CardContent>
        </Card>
      </Page>
    )
  }

  return (
    <Page title={t.signUpComplete.title} description={t.signUpComplete.description}>
      <Card>
        <CardContent>
          <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
            {/* 규칙 안내를 미리 */}
            <Field label={t.common.password} htmlFor="password" hint={passwordHint(password, t)}>
              <Input
                id="password"
                type="password"
                required
                autoFocus
                minLength={8}
                // 글자 수 상한은 대략적인 천장. 실제 판정은 hint 와 서버 @MaxBytes
                maxLength={MAX_PASSWORD_BYTES}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>

            <Field label={t.signUpComplete.confirmPassword} htmlFor="confirm-password">
              <Input
                id="confirm-password"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </Field>

            <Field label={t.common.nickname} htmlFor="nickname">
              <Input
                id="nickname"
                required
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
          </form>
        </CardContent>
      </Card>
    </Page>
  )
}
