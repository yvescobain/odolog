import { cleanup, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import readme from '../../../../README.md?raw'
import { Footer } from '@/app/layout/Footer'
import { GITHUB_URL } from '@/app/layout/githubUrl'
import { renderWithProviders } from '@/shared/lib/renderWithProviders'

describe('Footer', () => {
  afterEach(cleanup)

  it('저장소 링크는 새 탭으로, 주소는 README 의 배지와 같은 저장소', () => {
    renderWithProviders(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    )
    const link = screen.getByRole('link', { name: 'GitHub' })
    expect(link.getAttribute('href')).toBe(GITHUB_URL)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(readme).toContain(`${GITHUB_URL}/actions/workflows/ci.yml`)
  })
})
