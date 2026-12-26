import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'

import { fetchSocialLink, fetchSocialStatus, leaveTo, startSocialLink } from '@/features/auth/api/social'
import type { SocialProvider } from '@/features/auth/socialProvider'
import { SocialUnlink } from '@/features/account/components/SocialUnlink'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { Input } from '@/shared/ui/base/input'
import { Field } from '@/shared/ui/form/field'
import { FormActions } from '@/shared/ui/layout/page'
import { Section } from '@/shared/ui/layout/section'
import { ErrorText, NoticeText } from '@/shared/ui/state'
import { queryKeys } from '@/shared/api/queryKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import type { Messages } from '@/shared/i18n/messages/ko'

/** 외부 로그인 하나의 연결 구역. 서버에 키가 없거나 상태를 못 받으면 구역째 없음 */
export function SocialSection({ provider, passwordSet }: { provider: SocialProvider; passwordSet: boolean }) {
  const { t } = useI18n()
  const text = t.social[provider]
  const queryClient = useQueryClient()
  const status = useQuery({ queryKey: queryKeys.socialStatus(provider), queryFn: () => fetchSocialStatus(provider), staleTime: Infinity })
  const link = useQuery({ queryKey: queryKeys.socialLink(provider), queryFn: () => fetchSocialLink(provider) })

  // 그쪽에 다녀온 결과(백엔드 SocialLoginController). 주소에서는 바로 지움
  const [params, setParams] = useSearchParams()
  const [result, setResult] = useState(() => params.get(provider))
  useEffect(() => {
    if (params.has(provider)) setParams({}, { replace: true })
  }, [params, setParams, provider])

  const [currentPassword, setCurrentPassword] = useState('')
  const [failure, setFailure] = useState<{ caught: unknown } | null>(null)
  const [pending, setPending] = useState(false)

  if (status.data?.enabled !== true || link.data === undefined) {
    return null
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setResult(null)
    setFailure(null)
    setPending(true)

    try {
      const { authorizeUrl } = await startSocialLink(provider, currentPassword)
      leaveTo(authorizeUrl)
    } catch (caught) {
      setFailure({ caught })
    } finally {
      // 뒤로 가기로 돌아온 화면에 비밀번호가 남지 않게
      setCurrentPassword('')
      setPending(false)
    }
  }

  return (
    <Section title={text.title} description={text.description}>
      <Card>
        <CardContent>
          {link.data.linked ? (
            <div className="flex flex-col gap-5">
              <p className="text-body">{text.linked}</p>
              {result === 'linked' && <NoticeText message={text.justLinked} />}
              {result === 'another' && <ErrorText message={text.another} />}
              {passwordSet ? (
                <SocialUnlink
                  provider={provider}
                  onUnlinked={() => {
                    queryClient.setQueryData(queryKeys.socialLink(provider), { linked: false })
                    setResult('unlinked')
                  }}
                />
              ) : (
                <p className="text-caption text-muted-foreground">{t.social.noPassword}</p>
              )}
            </div>
          ) : !passwordSet ? (
            // 연결에도 비밀번호 확인이 필요함
            <p className="text-caption text-muted-foreground">{t.social.noPassword}</p>
          ) : (
            <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
              <Field label={t.password.current} htmlFor={`${provider}-current-password`}>
                <Input
                  id={`${provider}-current-password`}
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
              </Field>

              {failure !== null ? (
                <ErrorText message={errorMessage(failure.caught, t, text.linkFailed)} />
              ) : result === 'cancelled' ? (
                <NoticeText message={text.linkCancelled} />
              ) : result === 'unlinked' ? (
                <NoticeText message={text.unlinked} />
              ) : (
                result !== null && <ErrorText message={linkFailure(provider, result, t)} />
              )}

              <FormActions>
                <Button type="submit" disabled={pending}>
                  {pending ? text.submitting : text.submit}
                </Button>
              </FormActions>
            </form>
          )}
        </CardContent>
      </Card>
    </Section>
  )
}

/** 모르는 이유(새 백엔드 + 옛 화면)는 일반 실패로 */
function linkFailure(provider: SocialProvider, reason: string, t: Messages) {
  if (reason === 'taken') return t.social[provider].taken
  if (reason === 'busy') return t.social.busy
  return t.social[provider].linkFailed
}
