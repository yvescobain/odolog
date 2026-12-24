import { en } from '@/shared/i18n/messages/en'
import { ko } from '@/shared/i18n/messages/ko'
import type { Messages } from '@/shared/i18n/messages/ko'
import { LANGUAGE_CODES } from '@/shared/lib/preferences'
import type { Language, UnitSystem } from '@/shared/lib/preferences'

/** 고를 수 있는 언어. 이름은 사전의 languages(언어마다 자기 글자) */
export const LANGUAGES: readonly Language[] = LANGUAGE_CODES

interface LanguageInfo {
  /** 문서 lang 속성. 글꼴·자간 규칙과 화면 낭독기 발음의 기준 */
  tag: string
  /** 브라우저 태그가 다른 언어일 때 쓰는 로케일 */
  locale: string
  /** 사전. 첫 번들에 든 것은 바로, 나머지는 고를 때 받음 */
  messages: Messages | (() => Promise<Messages>)
  /** 지역을 추정하지 못했을 때의 기본 조합 */
  currency: string
  unitSystem: UnitSystem
}

/**
 * 언어마다 다른 것은 전부 여기. 언어를 더하면 이 표와 LANGUAGE_CODES, 백엔드 Language 를 같이
 * 한국어·영어만 첫 번들. 사전이 한 벌에 수십 kB 라 전부 넣으면 첫 번들이 500kB 를 넘음
 */
export const LANGUAGE_INFO: Record<Language, LanguageInfo> = {
  KO: { tag: 'ko', locale: 'ko-KR', messages: ko, currency: 'KRW', unitSystem: 'KM_PER_L' },
  EN: { tag: 'en', locale: 'en-US', messages: en, currency: 'USD', unitSystem: 'L_PER_100KM' },
  JA: {
    tag: 'ja',
    locale: 'ja-JP',
    messages: () => import('@/shared/i18n/messages/ja').then((module) => module.ja),
    currency: 'JPY',
    unitSystem: 'KM_PER_L',
  },
  ZH: {
    tag: 'zh',
    locale: 'zh-CN',
    messages: () => import('@/shared/i18n/messages/zh').then((module) => module.zh),
    currency: 'CNY',
    unitSystem: 'L_PER_100KM',
  },
}

/** 받아 둔 사전. 첫 화면을 그리기 전에 받으면(main.tsx) 빈 화면 없이 그 언어로 시작 */
const received: Partial<Record<Language, Messages>> = {}

/** 바로 쓸 수 있는 사전. 첫 번들에 든 것과 받아 둔 것 */
export function bundledMessages(): Partial<Record<Language, Messages>> {
  const bundled: Partial<Record<Language, Messages>> = { ...received }
  for (const code of LANGUAGES) {
    const { messages } = LANGUAGE_INFO[code]
    if (typeof messages !== 'function') bundled[code] = messages
  }
  return bundled
}

/** 사전 받기. 받지 못하면(오프라인) 영어로 */
export async function loadMessages(language: Language): Promise<Messages> {
  const { messages } = LANGUAGE_INFO[language]
  if (typeof messages !== 'function') return messages
  try {
    const dictionary = await messages()
    received[language] = dictionary
    return dictionary
  } catch {
    return en
  }
}
