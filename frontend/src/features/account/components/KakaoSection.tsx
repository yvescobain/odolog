import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'

import { fetchKakaoLink, fetchKakaoStatus, leaveTo, startKakaoLink } from '@/features/auth/api/kakao'
import { KakaoUnlink } from '@/features/account/components/KakaoUnlink'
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

/** 카카오 연결 구역. 서버에 키가 없거나 상태를 못 받으면 구역째 없음 */
export function KakaoSection({ passwordSet }: { passwordSet: boolean }) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const status = useQuery({ queryKey: queryKeys.kakaoStatus(), queryFn: fetchKakaoStatus, staleTime: Infinity })
  const link = useQuery({ queryKey: queryKeys.kakaoLink(), queryFn: fetchKakaoLink })

  // 카카오에 다녀온 결과(백엔드 SocialLoginController). 주소에서는 바로 지움
  const [params, setParams] = useSearchParams()
  const [result, setResult] = useState(() => params.get('kakao'))
  useEffect(() => {
    if (params.has('kakao')) setParams({}, { replace: true })
  }, [params, setParams])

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
      const { authorizeUrl } = await startKakaoLink(currentPassword)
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
    <Section title={t.profile.kakao.title} description={t.profile.kakao.description}>
      <Card>
        <CardContent>
          {link.data.linked ? (
            <div className="flex flex-col gap-5">
              <p className="text-body">{t.profile.kakao.linked}</p>
              {result === 'linked' && <NoticeText message={t.profile.kakao.justLinked} />}
              {result === 'another' && <ErrorText message={t.profile.kakao.another} />}
              {passwordSet ? (
                <KakaoUnlink
                  onUnlinked={() => {
                    queryClient.setQueryData(queryKeys.kakaoLink(), { linked: false })
                    setResult('unlinked')
                  }}
                />
              ) : (
                <p className="text-caption text-muted-foreground">{t.profile.kakao.onlyWay}</p>
              )}
            </div>
          ) : (
            <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
              <Field label={t.password.current} htmlFor="kakao-current-password">
                <Input
                  id="kakao-current-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
              </Field>

              {failure !== null ? (
                <ErrorText message={errorMessage(failure.caught, t, t.profile.kakao.failed)} />
              ) : result === 'cancelled' ? (
                <NoticeText message={t.profile.kakao.cancelled} />
              ) : result === 'unlinked' ? (
                <NoticeText message={t.profile.kakao.unlinked} />
              ) : (
                result !== null && <ErrorText message={linkFailure(result, t)} />
              )}

              <FormActions>
                <Button type="submit" disabled={pending}>
                  {pending ? t.profile.kakao.submitting : t.profile.kakao.submit}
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
function linkFailure(reason: string, t: Messages) {
  if (reason === 'taken') return t.profile.kakao.taken
  if (reason === 'busy') return t.kakao.busy
  return t.profile.kakao.failed
}
