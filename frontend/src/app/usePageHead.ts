import { useEffect } from 'react'
import { useLocation } from 'react-router'

import { findGuide, GUIDES } from '@/app/guide/content'
import { landingLanguage, LANDING_PATHS } from '@/app/landingPaths'
import { useAuth } from '@/features/auth/context/AuthContext'
import { useI18n } from '@/shared/i18n/I18nContext'
import { LANGUAGE_INFO, LANGUAGES } from '@/shared/i18n/languages'

/** 검색 결과에 실릴 정식 주소의 앞부분. index.html·robots.txt·sitemap.xml 과 중복(함께 수정) */
export const SITE_URL = 'https://odolog.dev'

/** 검색에 올릴 화면. 나머지는 전부 noindex, sitemap.xml 과 같은 목록 */
export const INDEXED_PATHS: readonly string[] = [...Object.values(LANDING_PATHS), '/privacy', '/terms', ...GUIDES.map(({ path }) => path)]

/** 주소마다 다른 문서 제목·설명·정식 주소·검색 허용. 빌드도 이 결과를 HTML 에 담음(tools/prerender.mjs) */
export function usePageHead() {
  const { t } = useI18n()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const signedIn = user !== null

  useEffect(() => {
    document.title = titleOf(pathname)
    document.querySelector('meta[name="description"]')?.setAttribute('content', findGuide(pathname)?.description ?? t.app.description)

    const indexed = INDEXED_PATHS.includes(pathname)
    setHeadElement('link[rel="canonical"]', indexed ? { tag: 'link', rel: 'canonical', href: SITE_URL + pathname } : null)
    setHeadElement('meta[name="robots"]', indexed ? null : { tag: 'meta', name: 'robots', content: 'noindex' })

    setAlternates(landingLanguage(pathname) !== undefined)

    function titleOf(path: string) {
      const guide = findGuide(path)
      if (guide !== undefined) return `${guide.headTitle} | ${t.app.name}`
      if (path === '/privacy') return `${t.legal.privacy.title} · ${t.app.name}`
      if (path === '/terms') return `${t.legal.terms.title} · ${t.app.name}`
      // 소개 화면만 찾는 말이 든 긴 제목. 로그인한 홈은 탭에서 짧게
      return landingLanguage(path) !== undefined && !signedIn ? t.app.title : t.app.name
    }
  }, [pathname, signedIn, t])
}

/** head 의 요소 하나를 맞춤. null 이면 지움 */
function setHeadElement(selector: string, spec: ({ tag: 'link' | 'meta' } & Record<string, string>) | null) {
  document.head.querySelector(selector)?.remove()
  if (spec === null) return
  const { tag, ...attributes } = spec
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  document.head.append(element)
}

/** 언어별 소개 화면끼리 서로 가리킴. 검색이 보는 사람의 언어로 골라 보여 주게 */
function setAlternates(landing: boolean) {
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((link) => link.remove())
  if (!landing) return
  const links = [...LANGUAGES.map((code) => [LANGUAGE_INFO[code].tag, LANDING_PATHS[code]]), ['x-default', '/']]
  for (const [hreflang, path] of links) {
    const link = document.createElement('link')
    link.rel = 'alternate'
    link.hreflang = hreflang
    link.href = SITE_URL + path
    document.head.append(link)
  }
}
