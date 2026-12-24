import { useState } from 'react'
import { Menu } from '@base-ui/react/menu'
import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'

import { pageLanguage, LANDING_PATHS } from '@/app/landingPaths'
import { LANGUAGE_TRIGGER_CLASS } from '@/app/layout/languageTriggerClass'
import { LanguageTriggerContent } from '@/app/layout/LanguageTrigger'
import { updateProfile } from '@/features/account/api/endpoints'
import { useAuth } from '@/features/auth/context/AuthContext'
import { queryKeys } from '@/shared/api/queryKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { LANGUAGE_INFO, LANGUAGES } from '@/shared/i18n/languages'
import type { Language } from '@/shared/lib/preferences'
import { cn } from '@/shared/ui/cn'

/**
 * 헤더의 언어 메뉴. 지구본 + 지금 언어, 펼치면 언어마다 자기 글자로(한국어·English)
 * 로그인 전에는 브라우저에 기억, 로그인 뒤에는 계정 설정에 바로 저장. 같은 자리에서 바꾸게
 * 이름표는 두 언어를 함께. 지금 언어를 못 읽는 사람도 찾게
 */
export function LanguageMenu({ className }: { className?: string }) {
  const { user, replaceUser } = useAuth()
  const { language, t, chooseLanguage } = useI18n()
  const dialog = useDialog()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [saving, setSaving] = useState(false)

  async function select(next: Language) {
    if (next === language) return
    if (user === null) {
      chooseLanguage(next)
      // 소개 화면은 언어마다 주소가 다르고, 안내 글은 한국어뿐이라 그 언어의 소개로
      if (pageLanguage(pathname) !== undefined) navigate(LANDING_PATHS[next])
      return
    }

    setSaving(true)
    try {
      replaceUser(await updateProfile({ language: next }))
      // 내 정보의 설정 저장과 같은 규칙. 화면 밖에서 설정이 바뀌면 차량 캐시를 버림
      queryClient.removeQueries({ queryKey: queryKeys.allVehicles() })
    } catch {
      void dialog.alert(t.header.languageFailed)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`${t.header.language}: ${t.languages[language]}`}
        title={t.header.language}
        disabled={saving}
        className={cn(LANGUAGE_TRIGGER_CLASS, className)}
      >
        <LanguageTriggerContent />
      </Menu.Trigger>

      <Menu.Portal>
        {/* 헤더(z-50) 위로 */}
        <Menu.Positioner side="bottom" align="end" sideOffset={8} className="z-[60] outline-none">
          <Menu.Popup className="glass min-w-40 origin-[var(--transform-origin)] rounded-2xl border border-border bg-glass-bar p-1.5 text-body text-foreground shadow-glass outline-none transition-[opacity,scale] duration-150 ease-apple data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:transition-none">
            <Menu.RadioGroup value={language} onValueChange={(next: Language) => void select(next)}>
              {LANGUAGES.map((code) => (
                <Menu.RadioItem
                  key={code}
                  value={code}
                  closeOnClick
                  // 언어 이름은 그 언어로 읽게
                  lang={LANGUAGE_INFO[code].tag}
                  className="flex cursor-default items-center justify-between gap-6 rounded-xl px-3 py-2 outline-none select-none data-[highlighted]:bg-glass-control-hover data-[highlighted]:text-strong"
                >
                  {t.languages[code]}
                  <Menu.RadioItemIndicator>
                    <Check className="size-4 text-strong" strokeWidth={2.25} aria-hidden="true" />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
