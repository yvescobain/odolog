import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router'

import { AgreementLine } from '@/features/auth/components/AgreementLine'
import { KakaoLoginButton } from '@/features/auth/components/KakaoLoginButton'
import { useAuth } from '@/features/auth/context/AuthContext'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { Field } from '@/shared/ui/form/field'
import { Input } from '@/shared/ui/base/input'
import { FormActions, Page } from '@/shared/ui/layout/page'
import { ErrorText, LoadingText, NoticeText } from '@/shared/ui/state'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { MAX_EMAIL_LENGTH } from '@/shared/lib/limits'
import { requestSignUpVerification } from '@/features/auth/api/endpoints'

export function SignUpPage() {
  const { user, loading } = useAuth()
  const { t, language } = useI18n()

  const [email, setEmail] = useState('')
  // 보낸 주소. 있으면 폼 대신 메일 확인 안내
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  // 세션 복구 전 판단 금지. 폼이 잠깐 보였다 사라지지 않게
  if (loading) {
    return <LoadingText className="justify-center py-24" />
  }

  // 이미 로그인했으면 가입 폼 대신 목록으로
  if (user !== null) {
    return <Navigate to="/vehicles" replace />
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setPending(true)

    try {
      // 메일은 지금 화면의 언어로. 이미 가입된 주소여도 같은 응답
      await requestSignUpVerification({ email, language })
      setSentTo(email)
    } catch (caught) {
      // 400 = 검증 실패, 429 = 요청 과다
      setError(errorMessage(caught, t, t.signUp.failed))
    } finally {
      setPending(false)
    }
  }

  return (
    <Page title={t.signUp.title} description={t.signUp.description}>
      {/* 폼 + 안내 문구 한 덩어리. 폭은 AuthLayout 담당 */}
      <div className="flex flex-col gap-6">
        <Card>
          <CardContent>
            {sentTo !== null ? (
              <div className="flex flex-col gap-4">
                {/* 가입 여부 비공개. 이미 가입된 주소도 같은 안내 */}
                <NoticeText message={t.signUp.sent(sentTo)} />
                <p className="text-caption leading-relaxed text-muted-foreground">{t.signUp.sentDetail}</p>
                <FormActions>
                  <Button variant="secondary" onClick={() => setSentTo(null)}>
                    {t.signUp.otherEmail}
                  </Button>
                </FormActions>
              </div>
            ) : (
              <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
                <Field label={t.common.email} htmlFor="email" hint={t.signUp.hint}>
                  <Input
                    id="email"
                    type="email"
                    required
                    maxLength={MAX_EMAIL_LENGTH}
                    autoComplete="email"
                    placeholder={t.common.emailPlaceholder}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </Field>

                {error !== null && <ErrorText message={error} />}

                <FormActions>
                  <Button type="submit" disabled={pending}>
                    {pending ? t.signUp.submitting : t.signUp.submit}
                  </Button>
                </FormActions>

                {/* 가입 전에 읽을 수 있게 버튼 바로 아래 */}
                <AgreementLine />
              </form>
            )}
            {sentTo === null && <KakaoLoginButton label={t.kakao.start} />}
          </CardContent>
        </Card>

        <p className="text-center text-caption text-muted-foreground">
          {t.signUp.haveAccount}{' '}
          <Link
            to="/login"
            className="text-strong transition-opacity duration-200 ease-apple hover:opacity-70"
          >
            {t.signUp.login}
          </Link>
        </p>
      </div>
    </Page>
  )
}
