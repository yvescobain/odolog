import { expect, test, type Page } from '@playwright/test'

import { errorGuard, registerVehicle, signUp, uniqueEmail } from './helpers.ts'

// 폰에서 키보드가 올라오면 입력하는 칸이 헤더와 키보드 사이 가운데로
// 브라우저 시험에는 화면 키보드가 없어 visualViewport 를 흉내 냄. 진짜 폰은 docs/QA.md 13-37
test.use({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true })

const KEYBOARD = 330
const guard = errorGuard()

test.beforeEach(async ({ page }) => {
  guard.reset()
  guard.watch(page)
  await page.addInitScript(`(() => {
    const viewport = Object.assign(new EventTarget(), { width: 390, height: 760, offsetTop: 0, offsetLeft: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: viewport })
    const typing = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'file', 'date'].includes(el.type)))
    let timer
    const update = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const height = typing(document.activeElement) ? 760 - ${KEYBOARD} : 760
        if (height !== viewport.height) { viewport.height = height; viewport.dispatchEvent(new Event('resize')) }
      }, 250)
    }
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', update)
  })()`)
})

test.afterEach(async () => {
  await guard.closeAll()
  expect(guard.errors).toEqual([])
})

/** 칸의 가운데가 헤더와 키보드 사이 가운데에서 얼마나 떨어졌는지 */
function offCenter(page: Page, id: string) {
  return page.evaluate<number>(`(() => {
    const box = document.getElementById('${id}').getBoundingClientRect()
    const header = document.querySelector('header').getBoundingClientRect().bottom
    return Math.abs(box.top + box.height / 2 - (header + ${760 - KEYBOARD}) / 2)
  })()`)
}

async function expectCentered(page: Page, id: string) {
  await expect.poll(() => offCenter(page, id), { message: `${id} 가 가운데가 아님`, timeout: 4000 }).toBeLessThan(12)
}

test('키보드가 올라오면 입력하는 칸이 가운데로 오고, 다음 칸도 따라온다', async ({ page }) => {
  await signUp(page, uniqueEmail('keyboard'))
  await registerVehicle(page, '78가7878', 30000)

  // 맨 위쪽 칸
  await page.locator('#odometer').tap()
  await expectCentered(page, 'odometer')

  // 펼쳐지는 폼. 키보드가 이미 열린 채 칸을 옮겨도, 맨 아래 메모까지
  await page.getByRole('button', { name: '주유 추가' }).tap()
  await expectCentered(page, 'fuel-odometer')
  for (const id of ['fuel-liters', 'fuel-cost', 'fuel-memo']) {
    await page.locator(`#${id}`).tap()
    await expectCentered(page, id)
  }

  // 적는 동안과 손으로 옮긴 뒤에는 그대로
  await page.evaluate('window.scrollBy(0, 90)')
  const before = await page.evaluate('window.scrollY')
  await page.keyboard.type('메모')
  await page.waitForTimeout(500)
  expect(await page.evaluate('window.scrollY')).toBe(before)

  // 화면 위쪽의 기록하기 버튼. 카드 머리로 가는 스크롤과 겹쳐도 끝은 칸이 가운데
  await page.reload()
  await page.getByRole('button', { name: '주유 기록하기' }).tap()
  await expectCentered(page, 'fuel-odometer')

  // 페이지 맨 아래의 칸. 키보드만큼 여백이 생겨 가운데까지 올라옴, 닫으면 여백도 사라짐
  await page.locator('#fuel-odometer').blur()
  await page.goto('/me')
  await page.getByRole('button', { name: '회원 탈퇴' }).tap()
  await expectCentered(page, 'withdraw-password')
  await page.locator('#withdraw-password').blur()
  await expect.poll(() => page.evaluate(`getComputedStyle(document.body).paddingBottom`)).toBe('0px')
})

test('짧은 로그인 화면에서도 가운데로 오고, 숫자 칸은 숫자 키패드를 부른다', async ({ page }) => {
  await page.goto('/login')
  for (const id of ['email', 'password']) {
    await page.locator(`#${id}`).tap()
    await expectCentered(page, id)
  }

  await signUp(page, uniqueEmail('keypad'))
  await registerVehicle(page, '79가7979', 30000)
  await expect(page.locator('#odometer')).toHaveAttribute('inputmode', 'numeric')
  await page.getByRole('button', { name: '주유 추가' }).tap()
  await expect(page.locator('#fuel-liters')).toHaveAttribute('inputmode', 'decimal')
  await expect(page.locator('#fuel-cost')).toHaveAttribute('inputmode', 'numeric')
})
