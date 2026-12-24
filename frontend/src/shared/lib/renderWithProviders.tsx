import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'

import { I18nContext } from '@/shared/i18n/I18nContext'
import type { I18nValue } from '@/shared/i18n/I18nContext'
import { ko } from '@/shared/i18n/messages/ko'
import { createFormatter } from '@/shared/lib/format'
import { DialogProvider } from '@/shared/ui/dialog/DialogProvider'

/** 화면 테스트 전용. 한국어·km·원화 고정, 테스트마다 새 조회 캐시. 언어 고르기 등은 overrides 로 */
export function renderWithProviders(ui: ReactNode, overrides: Partial<I18nValue> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const i18n: I18nValue = {
    language: 'KO',
    locale: 'ko-KR',
    timeZone: 'Asia/Seoul',
    currency: 'KRW',
    unitSystem: 'KM_PER_L',
    t: ko,
    f: createFormatter({ locale: 'ko-KR', language: 'KO', unitSystem: 'KM_PER_L', currency: 'KRW' }),
    chooseLanguage: () => {},
    ...overrides,
  }

  const result = render(
    <QueryClientProvider client={queryClient}>
      <I18nContext value={i18n}>
        <DialogProvider>{ui}</DialogProvider>
      </I18nContext>
    </QueryClientProvider>,
  )
  return { ...result, queryClient }
}

/** 앱 안 확인·알림 창에 답함. 창이 뜰 때까지 기다렸다가 그 이름의 버튼을 누르고 닫힐 때까지 */
export async function answerDialog(buttonName: string) {
  const dialog = await screen.findByRole('alertdialog')
  fireEvent.click(within(dialog).getByRole('button', { name: buttonName }))
  await waitFor(() => {
    if (screen.queryByRole('alertdialog') !== null) throw new Error('확인 창이 아직 열려 있음')
  })
}

/** 휠 칸을 열어 그 줄을 누름. 가운데에서 먼 줄은 숨겨져 있어 hidden 까지 찾음 */
export function pickOnWheel(field: string, option: string) {
  const button = screen.getByRole('button', { name: field })
  if (button.getAttribute('aria-expanded') === 'false') fireEvent.click(button)
  fireEvent.click(within(screen.getByRole('listbox', { name: field })).getByRole('option', { name: option, hidden: true }))
}
