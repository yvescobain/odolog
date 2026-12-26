import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'

import { SocialLoginButtons } from '@/features/auth/components/SocialLoginButtons'
import { toSocialProvider } from '@/features/auth/socialProvider'
import type { SocialProvider } from '@/features/auth/socialProvider'
import { keepSocialReturn, readSocialReturn } from '@/features/auth/socialReturn'
import { useSocialProviders } from '@/features/auth/useSocialProviders'
import { useAuth } from '@/features/auth/context/AuthContext'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { Field } from '@/shared/ui/form/field'
import { Input } from '@/shared/ui/base/input'
import { FormActions, Page } from '@/shared/ui/layout/page'
import { ErrorText, LoadingText, NoticeText } from '@/shared/ui/state'
import { ApiError } from '@/shared/api/client'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import type { Messages } from '@/shared/i18n/messages/ko'

export function LoginPage() {
  const { user, loading, login, acknowledgeSessionEnded } = useAuth()
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()

  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // 비밀번호가 틀렸을 때 누구에게나 같은 외부 로그인 안내. 가입 방법을 가려 말하면 계정이 있다는 것까지 알려 줌
  const [loginFailed, setLoginFailed] = useState(false)
  const socialProviders = useSocialProviders()

  // 이전 화면이 남긴 목적지(from)·안내(notice). 이번 이동에만 존재
  // notice 는 문장이 아니라 키. 언어는 이 화면이 정함
  const locationState = location.state as {
    from?: string
    notice?: keyof typeof t.login.notices
    /** from 이 누구의 주소였는지(세션이 끊긴 계정의 이메일) */
    owner?: string
  } | null
  // 외부 로그인에 다녀오면 history.state 가 없어 떠나기 전에 남긴 자리로
  const [socialReturn] = useState(readSocialReturn)
  const state: typeof locationState = locationState ?? socialReturn
  // 방금 이 화면의 주인이 비밀번호를 정한 경우만 주소를 채움. 세션 끊김은 다른 사람이 볼 수도 있어 비움
  const [email, setEmail] = useState(() => (state?.notice === 'passwordReset' ? (state.owner ?? '') : ''))
  // 외부 로그인에서 못 들어온 이유(백엔드 SocialLoginController). 주소에서는 바로 지움
  const [params, setParams] = useSearchParams()
  const [social] = useState(() => {
    const reason = params.get('social')
    return reason === null ? null : { reason, provider: toSocialProvider(params.get('via')) }
  })
  // 다른 계정으로 로그인하면 앞 계정의 차량 주소는 404. 그때는 목록으로
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null)
  const enteredEmail = submittedEmail ?? user?.email ?? null
  const otherAccount =
    state?.owner !== undefined &&
    enteredEmail !== null &&
    enteredEmail.trim().toLowerCase() !== state.owner.toLowerCase()
  const from = otherAccount ? '/vehicles' : (state?.from ?? '/vehicles')
  // 첫 렌더의 안내만 붙잡아 둠. history.state 는 새로고침에도 남기 때문
  const [noticeKey] = useState(state?.notice)
  const notice = noticeKey === undefined ? null : t.login.notices[noticeKey]

  useEffect(() => {
    // 안내를 뺀 state 로 바꿔치기. from·owner 는 남김
    if (state?.notice !== undefined) {
      if (state.notice === 'sessionEnded') acknowledgeSessionEnded()
      navigate(location.pathname, {
        replace: true,
        state: state.from === undefined ? null : { from: state.from, owner: state.owner },
      })
    }
  }, [state, location.pathname, navigate, acknowledgeSessionEnded])

  useEffect(() => {
    if (params.has('social')) setParams({}, { replace: true })
  }, [params, setParams])

  // 들어왔으면 남긴 자리는 다 씀
  useEffect(() => {
    if (user !== null) keepSocialReturn(null)
  }, [user])

  // 세션 복구 전 판단 금지. 폼이 잠깐 보이고 비밀번호 관리자가 채움
  if (loading) {
    return <LoadingText className="justify-center py-24" />
  }

  if (user !== null) {
    return <Navigate to={from} replace />
  }

  async function handleSubmit(event: FormEvent) {
    // 기본 제출(새로고침) 차단
    event.preventDefault()
    setError(null)
    setLoginFailed(false)
    setPending(true)

    try {
      setSubmittedEmail(email)
      await login({ email, password })
      const sameAccount = state?.owner === undefined || email.trim().toLowerCase() === state.owner.toLowerCase()
      navigate(sameAccount ? (state?.from ?? '/vehicles') : '/vehicles', { replace: true })
    } catch (caught) {
      // 401 사유는 서버가 통일
      setError(errorMessage(caught, t, t.login.failed))
      setLoginFailed(caught instanceof ApiError && caught.code === 'LOGIN_FAILED')
    } finally {
      setPending(false)
    }
  }

  return (
    <Page title={t.login.title} description={t.login.description}>
      {/* 폼 + 안내 문구 한 덩어리. 폭은 AuthLayout 담당 */}
      <div className="flex flex-col gap-6">
        <Card>
          <CardContent>
            <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
              <Field label={t.common.email} htmlFor="email">
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder={t.common.emailPlaceholder}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>

              <Field label={t.common.password} htmlFor="password">
                <Input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>

              {/* 실패가 있으면 실패만 표시 */}
              {error !== null ? (
                <div className="flex flex-col gap-2">
                  <ErrorText message={error} />
                  {loginFailed && socialProviders.length > 0 && (
                    <p className="text-caption text-muted-foreground">
                      {t.social.loginFailedHint(
                        new Intl.ListFormat(locale, { type: 'disjunction' }).format(
                          socialProviders.map((provider) => t.social[provider].name),
                        ),
                      )}
                    </p>
                  )}
                </div>
              ) : social?.reason === 'cancelled' ? (
                <NoticeText message={t.social[social.provider].cancelled} />
              ) : social !== null ? (
                <ErrorText message={socialFailure(social.provider, social.reason, t)} />
              ) : (
                notice !== null && <NoticeText message={notice} />
              )}

              <FormActions>
                <Button type="submit" disabled={pending}>
                  {pending ? t.login.submitting : t.login.submit}
                </Button>
              </FormActions>
            </form>
            <SocialLoginButtons
              kind="login"
              returnTo={state?.from === undefined ? null : { from: state.from, owner: state.owner }}
            />
          </CardContent>
        </Card>

        <p className="text-center text-caption text-muted-foreground">
          {t.login.noAccount}{' '}
          <Link
            to="/signup"
            className="text-strong transition-opacity duration-200 ease-apple hover:opacity-70"
          >
            {t.login.signUp}
          </Link>
        </p>

        <p className="text-center text-caption text-muted-foreground">
          <Link
            to="/forgot-password"
            className="transition-opacity duration-200 ease-apple hover:opacity-70"
          >
            {t.login.forgot}
          </Link>
        </p>
      </div>
    </Page>
  )
}

/** 모르는 이유(새 백엔드 + 옛 화면)는 일반 실패로 */
function socialFailure(provider: SocialProvider, reason: string, t: Messages) {
  if (reason === 'email') return t.social[provider].emailRequired
  if (reason === 'linked') return t.social[provider].linkedToAnother
  if (reason === 'busy') return t.social.busy
  return t.social[provider].failed
}
