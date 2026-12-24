import { detectPreferences, readStoredLanguage } from '@/shared/lib/preferences'
import type { Language } from '@/shared/lib/preferences'

/** 소개 화면의 언어별 주소. 검색 로봇이 언어마다 따로 읽게. nginx·sitemap.xml·tools/prerender.mjs 와 같은 목록 */
export const LANDING_PATHS: Record<Language, string> = { KO: '/', EN: '/en', JA: '/ja', ZH: '/zh' }

/** nginx 가 브라우저 언어로 보냈다는 표시. 직접 연 주소면 주소의 언어를 그대로 따름 */
const AUTO_HASH = '#auto'

export function landingLanguage(pathname: string): Language | undefined {
  return (Object.keys(LANDING_PATHS) as Language[]).find((code) => LANDING_PATHS[code] === pathname)
}

/** 주소가 언어를 정하는 화면. 소개 화면 넷과 한국어뿐인 안내 글 */
export function pageLanguage(pathname: string): Language | undefined {
  return landingLanguage(pathname) ?? (pathname.startsWith('/guide/') ? 'KO' : undefined)
}

/** 빌드가 본문까지 그려 둔 HTML 로 열렸는지(tools/prerender.mjs). 처음 그릴 때 화면을 비우지 않으려고 */
export const isPrerendered =
  typeof document !== 'undefined' && (document.getElementById('root')?.hasChildNodes() ?? false)

/**
 * 다른 언어의 소개 화면으로 가야 하면 그 주소. 직접 연 /en 은 주소대로
 * 고른 적 없는 사람이 '/' 를 직접 열면 옮기지 않음. 검색 로봇이 영어 브라우저로 와서 한국어를 못 읽음(사람은 nginx 가 보냄)
 */
export function preferredLanding(pathname: string, hash: string, fromInside: boolean): string | undefined {
  const saved = readStoredLanguage()
  const auto = hash === AUTO_HASH
  if (pathname !== '/' && !auto) return undefined
  const preferred = saved ?? (pathname === '/' && fromInside ? detectPreferences().language : undefined)
  const path = preferred === undefined ? pathname : LANDING_PATHS[preferred]
  // 표시만 떼는 경우도 같은 주소로 한 번
  return path === pathname && !auto ? undefined : path
}

/** 미리 그린 화면을 이어받기 전에 주소부터 정함. 그린 뒤 옮기면 본문이 잠깐 빔 */
export function settleLandingAddress() {
  const { pathname, hash } = window.location
  const elsewhere = landingLanguage(pathname) === undefined ? undefined : preferredLanding(pathname, hash, false)
  // 새로 열지 않고 주소만. '/' 를 다시 열면 nginx 가 또 브라우저 언어로 보냄
  if (elsewhere !== undefined) window.history.replaceState(null, '', elsewhere)
}
