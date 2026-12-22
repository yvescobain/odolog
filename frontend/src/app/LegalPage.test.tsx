import { cleanup, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { LegalPage } from '@/app/LegalPage'
import { Footer } from '@/app/layout/Footer'
import { en } from '@/shared/i18n/messages/en'
import { ja } from '@/shared/i18n/messages/ja'
import { ko } from '@/shared/i18n/messages/ko'
import { zh } from '@/shared/i18n/messages/zh'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

function renderInRouter(node: React.ReactNode) {
  return renderWithProviders(<MemoryRouter>{node}</MemoryRouter>)
}

const href = (name: string) => screen.getByText(name).closest('a')?.getAttribute('href')

describe('LegalPage', () => {
  afterEach(cleanup)

  it('방침은 절마다 제목과 문단, 초안 안내, 아래에 약관으로 가는 링크', () => {
    renderInRouter(<LegalPage kind="privacy" />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ko.legal.privacy.title)
    for (const section of ko.legal.privacy.sections) {
      expect(screen.getByText(section.heading)).toBeTruthy()
    }
    expect(screen.getByText(ko.legal.draftNotice)).toBeTruthy()
    expect(href('이용약관')).toBe('/terms')
  })

  it('약관에서는 방침으로 가는 링크', () => {
    renderInRouter(<LegalPage kind="terms" />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ko.legal.terms.title)
    expect(href('개인정보처리방침')).toBe('/privacy')
  })

  it('네 언어 모두 두 문서에 같은 수의 절·문단이 있고 빈 절이 없다 — 한 언어만 내용이 빠지지 않게', () => {
    for (const messages of [en, ja, zh]) {
      for (const kind of ['privacy', 'terms'] as const) {
        expect(messages.legal[kind].sections).toHaveLength(ko.legal[kind].sections.length)
        messages.legal[kind].sections.forEach((section, index) => {
          expect(section.heading.trim()).not.toBe('')
          expect(section.body.length, section.heading).toBeGreaterThan(0)
          expect(section.body.length, section.heading).toBe(ko.legal[kind].sections[index].body.length)
        })
      }
    }
  })
})

describe('Footer', () => {
  afterEach(cleanup)

  it('어느 화면에서든 방침·약관에 닿는다', () => {
    renderInRouter(<Footer />)
    expect(href('개인정보처리방침')).toBe('/privacy')
    expect(href('이용약관')).toBe('/terms')
  })
})
