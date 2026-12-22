import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { EyeOff } from 'lucide-react'

import { updateProfile } from '@/features/account/api/endpoints'
import type { UserResponse } from '@/features/auth/api/types'
import { useAuth } from '@/features/auth/context/AuthContext'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent } from '@/shared/ui/base/card'
import { ErrorText } from '@/shared/ui/state'
import { Companion } from '@/shared/ui/companion'
import { COMPANION_COLORS, COMPANION_SHAPES, companionLook } from '@/shared/ui/companion-look'
import type { CompanionLook } from '@/shared/ui/companion-look'
import { PaintChip } from '@/shared/ui/paint-chip'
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

          <Choices legend={words.shape}>
            {[...COMPANION_SHAPES, 'NONE' as const].map((shape) => (
              <Choice
                key={shape}
                name="companion-shape"
                label={words.shapes[shape]}
                checked={look.shape === shape}
                onSelect={() => setLook({ ...look, shape })}
              >
                {shape === 'NONE' ? (
                  <EyeOff className="size-5 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <Companion mood="awake" size={36} look={{ shape, color: look.color }} still />
                )}
              </Choice>
            ))}
          </Choices>

          {/* 숨기면 색은 뜻이 없음. 고른 색은 다시 보일 때를 위해 그대로 */}
          {look.shape !== 'NONE' && (
            <Choices legend={words.color}>
              {COMPANION_COLORS.map((color) => (
                <Choice
                  key={color}
                  name="companion-color"
                  label={color === 'AUTO' ? words.auto : t.vehicles.form.colors[color]}
                  checked={look.color === color}
                  onSelect={() => setLook({ ...look, color })}
                >
                  {color === 'AUTO' ? (
                    // 화면 모드를 따른다는 뜻의 반반
                    <span
                      aria-hidden="true"
                      className="size-8 rounded-full border border-border-strong bg-linear-to-r from-primary from-50% to-background to-50%"
                    />
                  ) : (
                    <PaintChip color={color} className="size-8" />
                  )}
                </Choice>
              ))}
            </Choices>
          )}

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

function Choices({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-caption leading-none font-medium text-muted-foreground">{legend}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

/** 진짜 라디오. 고른 것은 색이 아니라 바깥 고리로(PaintPicker 와 같은 모양) */
function Choice({
  name,
  label,
  checked,
  onSelect,
  children,
}: {
  name: string
  label: string
  checked: boolean
  onSelect: () => void
  children: ReactNode
}) {
  return (
    <label className="press cursor-pointer" title={label}>
      <input type="radio" name={name} className="peer sr-only" checked={checked} onChange={onSelect} aria-label={label} />
      <span className="flex size-12 items-center justify-center rounded-full border-2 border-transparent transition-colors duration-200 ease-apple peer-checked:border-strong peer-focus-visible:ring-3 peer-focus-visible:ring-ring">
        {children}
      </span>
    </label>
  )
}
