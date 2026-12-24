import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router'

import { isPrerendered, landingLanguage } from '@/app/landingPaths'
import { useAuth } from '@/features/auth/context/AuthContext'
import { I18nContext } from '@/shared/i18n/I18nContext'
import { LANGUAGE_INFO, bundledMessages, loadMessages } from '@/shared/i18n/languages'
import type { Messages } from '@/shared/i18n/messages/ko'
import { createFormatter } from '@/shared/lib/format'
import { detectPreferences, readStoredLanguage, storeLanguage } from '@/shared/lib/preferences'
import type { Language } from '@/shared/lib/preferences'

/** 브라우저 태그가 같은 언어면 그 지역 표기(en-GB 의 날짜 순서)를 살림 */
function localeFor(language: Language, browserTag: string) {
  const { tag, locale } = LANGUAGE_INFO[language]
  return browserTag.toLowerCase().startsWith(tag) ? browserTag : locale
}

/**
 * 언어·단위·통화·시간대 공급. 로그인하면 계정 설정, 아니면 브라우저 추정값
 * 언어만은 로그인 전에도 고를 수 있음(헤더). 계정 설정 > 소개 화면의 주소 > 고른 언어 > 지나온 소개 화면 > 브라우저 추정
 * 사용자 정보를 알아야 해서 shared 가 아니라 app 층
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  const detected = useMemo(() => detectPreferences(), [])
  const [chosen, setChosen] = useState(readStoredLanguage)

  // 로그인한 계정의 언어를 기억. 로그아웃해도 화면 언어가 브라우저 추정으로 돌아가지 않게
  // 상태는 그리는 중에 맞춤(효과에서 바꾸면 한 번 더 그림), 저장은 효과에서
  const accountLanguage = user?.language
  if (accountLanguage !== undefined && chosen !== accountLanguage) {
    setChosen(accountLanguage)
  }
  useEffect(() => {
    if (accountLanguage !== undefined) {
      storeLanguage(accountLanguage)
    }
  }, [accountLanguage])

  const chooseLanguage = useCallback((next: Language) => {
    storeLanguage(next)
    setChosen(next)
  }, [])

  // 소개 화면은 주소가 언어. 로그인했을지 모르는 동안은 고른 언어로(회원의 화면이 한국어로 번쩍이지 않게)
  const pathLanguage = loading && !isPrerendered ? undefined : landingLanguage(pathname)
  // /en 에서 가입으로 넘어가도 영어 그대로. '/' 는 누구나 처음 닿는 주소라 세지 않음
  const [visited, setVisited] = useState<Language>()
  if (pathLanguage !== undefined && pathLanguage !== 'KO' && visited !== pathLanguage) {
    setVisited(pathLanguage)
  }

  const language = accountLanguage ?? pathLanguage ?? chosen ?? visited ?? detected.language ?? 'EN'
  const timeZone = user?.timeZone ?? detected.timeZone ?? 'UTC'
  // 추정 못 한 지역은 언어의 기본 조합
  const currency = user?.currency ?? detected.currency ?? LANGUAGE_INFO[language].currency
  const unitSystem = user?.unitSystem ?? detected.unitSystem ?? LANGUAGE_INFO[language].unitSystem

  // 첫 번들 밖의 사전은 고를 때 받음. 받는 동안은 앞서 보이던 사전 그대로(빈 화면 대신)
  const [loaded, setLoaded] = useState<Partial<Record<Language, Messages>>>(bundledMessages)
  const ready = loaded[language]
  const [shown, setShown] = useState<{ language: Language; t: Messages } | undefined>(
    ready === undefined ? undefined : { language, t: ready },
  )
  if (ready !== undefined && (shown?.language !== language || shown.t !== ready)) {
    setShown({ language, t: ready })
  }
  useEffect(() => {
    if (ready !== undefined) return
    let current = true
    void loadMessages(language).then((messages) => {
      if (current) setLoaded((before) => ({ ...before, [language]: messages }))
    })
    return () => {
      current = false
    }
  }, [language, ready])

  // 말(사전)과 표기(단위 띄어쓰기·로케일)는 같은 언어로. 받는 동안 둘이 갈리지 않게
  const shownLanguage = shown?.language
  const shownT = shown?.t
  const value = useMemo(() => {
    if (shownLanguage === undefined || shownT === undefined) return undefined
    const locale = localeFor(shownLanguage, navigator.language)
    return {
      language: shownLanguage,
      locale,
      timeZone,
      currency,
      unitSystem,
      t: shownT,
      f: createFormatter({ locale, language: shownLanguage, unitSystem, currency }),
      chooseLanguage,
    }
  }, [shownLanguage, shownT, timeZone, currency, unitSystem, chooseLanguage])

  // 문서 언어(제목은 usePageHead). 스크린리더 발음과 번역 제안, 한자 글꼴의 기준
  useEffect(() => {
    if (value === undefined) return
    document.documentElement.lang = LANGUAGE_INFO[value.language].tag
  }, [value])

  // 첫 화면이 아직 받지 못한 언어일 때만. 아주 잠깐
  if (value === undefined) return null

  return <I18nContext value={value}>{children}</I18nContext>
}
