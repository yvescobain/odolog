import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router'

import { useAuth } from '@/features/auth/context/AuthContext'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { Input } from '@/shared/ui/base/input'
import { Field } from '@/shared/ui/form/field'
import { FormActions } from '@/shared/ui/layout/page'
import { ErrorText } from '@/shared/ui/state'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { useFocusReturn } from '@/shared/lib/hooks/useFocusReturn'

/** 탈퇴 요청은 세션 종료까지 함께라 AuthContext 의 withdraw 사용 */
export function WithdrawCard() {
  const { withdraw } = useAuth()
  const { t } = useI18n()
  const dialog = useDialog()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // 취소하면 포커스를 탈퇴 버튼으로. 안 하면 페이지 맨 앞으로 떨어짐
  const openButtonRef = useRef<HTMLButtonElement>(null)
  useFocusReturn(open, null, openButtonRef)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    // 되돌릴 수 없어 비밀번호를 넣은 뒤에도 한 번 더
    if (!(await dialog.confirm(t.profile.withdraw.confirm, { confirmLabel: t.profile.withdraw.submit, destructive: true }))) return
    setPending(true)

    try {
      // replace: 뒤로가기로 복귀 방지. 이동은 상태 지우기와 함께(AuthProvider)
      await withdraw({ password }, () => navigate('/', { replace: true }))
    } catch (caught) {
      // 401 = 비밀번호 오류. 전역 401 처리 제외 경로
      setError(errorMessage(caught, t, t.profile.withdraw.failed))
      // 성공 시 화면 이탈, 실패 시에만 복구
      setPending(false)
    }
  }

  return (
    <Card>
      <CardContent>
        {open ? (
          <div className="form-open">
            <div>
              <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
                {/* 본인 확인용 비밀번호 */}
                <Field
                  label={t.common.password}
                  htmlFor="withdraw-password"
                  hint={t.profile.withdraw.passwordHint}
                >
                  <Input
                    id="withdraw-password"
                    type="password"
                    required
                    // 펼치자마자 입력. 열고 Tab 을 더 눌러야 하면 안 됨
                    autoFocus
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </Field>

                {error !== null && <ErrorText message={error} />}

                <FormActions>
                  <Button type="submit" variant="destructive" disabled={pending}>
                    {pending ? t.profile.withdraw.submitting : t.profile.withdraw.submit}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setOpen(false)
                      setPassword('')
                      setError(null)
                    }}
                  >
                    {t.common.cancel}
                  </Button>
                </FormActions>
              </form>
            </div>
          </div>
        ) : (
          // 차량 삭제와 같은 모양. 늘 세로로 쌓고 -ml-3.5 로 버튼 안쪽 여백만큼 당겨 안내문 왼쪽 선에 맞춤
          <div className="flex flex-col items-start gap-2">
            <p className="text-caption text-muted-foreground">{t.profile.withdraw.note}</p>
            {/* 채우지 않은 빨간 버튼 */}
            <Button
              ref={openButtonRef}
              variant="destructive"
              size="sm"
              className="-ml-3.5"
              onClick={() => setOpen(true)}
            >
              {t.profile.withdraw.open}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
