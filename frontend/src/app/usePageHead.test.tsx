import { cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { INDEXED_PATHS, SITE_URL, usePageHead } from '@/app/usePageHead'
import type { UserResponse } from '@/features/auth/api/types'
import { ko } from '@/shared/i18n/messages/ko'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'
import html from '../../index.html?raw'
import robots from '../../public/robots.txt?raw'
import sitemap from '../../public/sitemap.xml?raw'

const auth = { user: null as UserResponse | null }
vi.mock('@/features/auth/context/AuthContext', () => ({ useAuth: () => auth }))

function Probe() {
  usePageHead()
  return null
}

function open(path: string) {
  cleanup()
  renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Probe />
    </MemoryRouter>,
  )
}

const canonical = () => document.querySelector('link[rel="canonical"]')?.getAttribute('href')
const robotsMeta = () => document.querySelector('meta[name="robots"]')?.getAttribute('content')

describe('문서 제목과 검색 허용', () => {
  beforeEach(() => {
    auth.user = null
  })
  afterEach(cleanup)

  it('소개 화면은 찾는 말이 든 제목, 로그인한 홈은 앱 이름', () => {
    open('/')
    expect(document.title).toBe(ko.app.title)

    auth.user = { nickname: '수' } as UserResponse
    open('/')
    expect(document.title).toBe(ko.app.name)
  })

  it('공개 화면은 정식 주소를 갖고 검색에 열려 있다', () => {
    open('/terms')
    expect(document.title).toBe(`${ko.legal.terms.title} · ${ko.app.name}`)
    expect(canonical()).toBe(`${SITE_URL}/terms`)
    expect(robotsMeta()).toBeUndefined()
  })

  it('언어별 소개 화면은 서로를 가리키고, 다른 화면에서는 지워진다', () => {
    const alternates = () =>
      [...document.querySelectorAll('link[rel="alternate"]')].map((link) => `${link.getAttribute('hreflang')} ${link.getAttribute('href')}`)
    open('/en')
    expect(canonical()).toBe(`${SITE_URL}/en`)
    expect(alternates()).toEqual([
      `ko ${SITE_URL}/`,
      `en ${SITE_URL}/en`,
      `ja ${SITE_URL}/ja`,
      `zh ${SITE_URL}/zh`,
      `x-default ${SITE_URL}/`,
    ])
    open('/login')
    expect(alternates()).toEqual([])
  })

  it('나머지는 noindex 이고, 공개 화면으로 돌아오면 풀린다', () => {
    for (const path of ['/login', '/reset-password', '/vehicles/abc']) {
      open(path)
      expect(robotsMeta()).toBe('noindex')
      expect(canonical()).toBeUndefined()
    }
    open('/')
    expect(robotsMeta()).toBeUndefined()
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)
  })
})

describe('검색 로봇이 읽는 파일', () => {
  it('사이트맵은 검색에 올릴 화면과 같다', () => {
    const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])
    expect(urls).toEqual(INDEXED_PATHS.map((path) => SITE_URL + path))
    expect(robots).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`)
  })

  it('index.html 의 제목·설명·공유 미리보기는 한국어 사전과 같다', () => {
    expect(html).toContain(`<title>${ko.app.title}</title>`)
    expect(html).toContain(`<meta name="description" content="${ko.app.description}" />`)
    expect(html).toContain(`<meta property="og:title" content="${ko.app.title}" />`)
    expect(html).toContain(`<meta property="og:description" content="${ko.app.description}" />`)
    expect(html).toContain(`<meta property="og:image" content="${SITE_URL}/og.png" />`)
  })
})
