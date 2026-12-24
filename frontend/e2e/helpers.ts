import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { expect, type Browser, type Locator, type Page } from '@playwright/test'

/** 테스트마다 새 계정. 같은 DB 를 쓰는 흐름끼리 섞이지 않게 */
export function uniqueEmail(label: string) {
  return `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@e2e.test`
}

export const PASSWORD = 'garage-e2e-2741'

/** E2E 백엔드의 로그 파일(TestOdoLogApplication). 메일 서버가 없어 가입 링크가 여기에만 남음 */
const BACKEND_LOG = resolve(import.meta.dirname, '../../build/e2e-backend.log')

/** 그 주소로 보낸 가장 최근 가입 링크. 발송은 다른 스레드라 나타날 때까지 기다림 */
export async function signUpLink(email: string) {
  let link: string | null = null
  await expect
    .poll(() => {
      const marker = `(${email}): `
      const line = readFileSync(BACKEND_LOG, 'utf8')
        .split('\n')
        .findLast((entry) => entry.includes(marker))
      link = line === undefined ? null : line.slice(line.indexOf(marker) + marker.length).trim()
      return link
    }, { timeout: 15_000 })
    .not.toBeNull()
  return link as unknown as string
}

/** 그 주소로 보낸 가장 최근 주소 변경 링크. 가입 링크와 같은 로그 줄 모양(새 주소로 찍힘) */
export const emailChangeLink = signUpLink

/** 그 주소로 보낸 가장 최근 공유 초대 링크. 같은 주소의 가입 링크와 섞이지 않게 경로로 거름 */
export async function shareInviteLink(email: string) {
  let link: string | null = null
  await expect
    .poll(() => {
      const marker = `(${email}): `
      const line = readFileSync(BACKEND_LOG, 'utf8')
        .split('\n')
        .findLast((entry) => entry.includes(marker) && entry.includes('/vehicle-invitations/accept'))
      link = line === undefined ? null : line.slice(line.indexOf(marker) + marker.length).trim()
      return link
    }, { timeout: 15_000 })
    .not.toBeNull()
  return link as unknown as string
}

/** 주소만 넣고 링크 요청. 버튼 이름 대신 submit 으로 찾아 언어와 무관하게 */
export async function requestSignUp(page: Page, email: string) {
  await page.goto('/signup')
  await page.locator('#email').fill(email)
  await page.locator('form button[type="submit"]').click()
  await expect(page.getByRole('status').filter({ hasText: email })).toBeVisible()
}

/** 링크 요청 → 메일 링크 → 비밀번호·닉네임. 가입을 마치면 그대로 로그인 */
export async function signUp(page: Page, email: string, nickname = 'e2e') {
  await requestSignUp(page, email)
  await page.goto(await signUpLink(email))
  await page.locator('#password').fill(PASSWORD)
  await page.locator('#confirm-password').fill(PASSWORD)
  await page.locator('#nickname').fill(nickname)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/vehicles$/)
}

export async function registerVehicle(page: Page, plate: string, odometer: number) {
  await page.goto('/vehicles/new')
  await page.locator('#plateNumber').fill(plate)
  await page.locator('#manufacturer').fill('기아')
  await page.locator('#modelName').fill('카니발')
  await page.locator('#modelYear').fill('2020')
  await page.locator('#odometer').fill(String(odometer))
  await page.getByRole('button', { name: '등록', exact: true }).click()
  // 주소는 숫자 PK 가 아니라 12자 공개 id
  await expect(page).toHaveURL(/\/vehicles\/[A-Za-z0-9]{12}$/)
  return page.url()
}

/**
 * 콘솔 오류·처리 안 된 예외 모으기. 확인 창(앱 안의 alertdialog)은 전부 수락 — 맨 끝 버튼이 확인
 * 창의 문구를 직접 보려는 시험은 answerDialogsByHand 로 자동 수락을 끔
 * browser.newPage() 로 연 페이지도 같은 감시를 받게 open 으로 열고, 끝나면 closeAll
 */
export function errorGuard() {
  const errors: string[] = []
  const opened: Page[] = []

  const dialogs = new Map<Page, Locator>()

  function watch(page: Page) {
    page.on('dialog', (dialog) => dialog.accept())
    const dialog = page.getByRole('alertdialog')
    dialogs.set(page, dialog)
    void page.addLocatorHandler(dialog, (shown) => shown.getByRole('button').last().click())
    page.on('console', (message) => {
      // 401·404 같은 예상된 응답은 브라우저가 스스로 찍는 줄. 화면 코드의 오류가 아님
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
        errors.push(message.text())
      }
    })
    page.on('pageerror', (error) => errors.push(error.message))
  }

  async function open(browser: Browser) {
    const page = await browser.newPage()
    opened.push(page)
    watch(page)
    return page
  }

  async function closeAll() {
    // 페이지마다 따로 만들어진 컨텍스트까지
    await Promise.all(opened.splice(0).map((page) => page.context().close()))
  }

  function reset() {
    errors.length = 0
  }

  /** 이 페이지의 확인 창은 시험이 직접 답함 */
  async function answerDialogsByHand(page: Page) {
    const dialog = dialogs.get(page)
    if (dialog !== undefined) await page.removeLocatorHandler(dialog)
  }

  return { errors, watch, open, closeAll, reset, answerDialogsByHand }
}
