import { expect, test, type Page } from '@playwright/test'

import { errorGuard, registerVehicle, signUp, uniqueEmail } from './helpers.ts'

const guard = errorGuard()

test.beforeEach(({ page }) => {
  guard.reset()
  guard.watch(page)
})

test.afterEach(async () => {
  await guard.closeAll()
  expect(guard.errors).toEqual([])
})

const ROW = 40

async function openExpenseForm(page: Page, plate: string) {
  await signUp(page, uniqueEmail('wheel'))
  await registerVehicle(page, plate, 10000)
  await page.getByRole('button', { name: '지출 기록하기' }).click()
}

/** 휠 가운데. 펼침 연출이 끝나 자리가 멈춘 뒤에 */
async function centerOf(page: Page, name: string) {
  const wheel = page.getByRole('listbox', { name, exact: true })
  await expect(wheel).toBeVisible()
  await page.waitForTimeout(900)
  const box = (await wheel.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const selected = (page: Page, name: string) =>
  page.getByRole('listbox', { name, exact: true }).locator('[aria-selected=true]')

test('컴퓨터: 날짜를 치거나, 버튼으로 휠을 열어 끌기·마우스 휠·줄 누르기로 고른다', async ({ page }) => {
  await openExpenseForm(page, '71가7171')
  const input = page.locator('input[type=date]')
  await input.fill('2025-06-15')
  await page.getByRole('button', { name: '변경', exact: true }).click()

  // 천천히 두 줄 끌면 두 달 뒤
  const month = await centerOf(page, '월')
  await page.mouse.move(month.x, month.y)
  await page.mouse.down()
  await page.mouse.move(month.x, month.y - ROW, { steps: 8 })
  await page.mouse.move(month.x, month.y - 2 * ROW, { steps: 8 })
  // 멈췄다 놓으면 관성 없음
  await page.waitForTimeout(200)
  await page.mouse.move(month.x, month.y - 2 * ROW)
  await page.mouse.up()
  await expect(input).toHaveValue('2025-08-15')

  // 바로 아래 줄을 누르면 한 칸
  await page.waitForTimeout(500)
  await page.mouse.click(month.x, month.y + ROW * 0.85)
  await expect(input).toHaveValue('2025-09-15')

  // 휠 위에서 굴려도 페이지는 그대로
  const day = await centerOf(page, '일')
  const before = await page.evaluate<number>('scrollY')
  await page.mouse.move(day.x, day.y)
  await page.mouse.wheel(0, 170)
  await expect(input).toHaveValue('2025-09-17')
  expect(await page.evaluate<number>('scrollY')).toBe(before)
})

test('유종도 휠로 고르고, 고른 값이 주유 기록에 남는다', async ({ page }) => {
  await signUp(page, uniqueEmail('fuel-type'))
  await registerVehicle(page, '73가7373', 10000)
  await page.getByRole('button', { name: '주유 기록하기' }).click()
  await page.locator('#fuel-odometer').fill('10500')
  await page.locator('#fuel-liters').fill('40')
  await page.locator('#fuel-cost').fill('70000')

  const field = page.locator('#fuel-type')
  await expect(field).toContainText('모름')
  await field.click()
  await centerOf(page, '유종')
  // 모름 → 휘발유 → 고급 휘발유 → 경유
  const wheel = page.getByRole('listbox', { name: '유종' })
  await wheel.focus()
  for (let i = 0; i < 3; i += 1) await wheel.press('ArrowDown')
  await expect(field).toContainText('경유')

  await page.locator('form').filter({ has: page.locator('#fuel-odometer') }).locator('button[type=submit]').click()
  await expect(page.locator('#fuel-odometer')).toHaveCount(0)
  await expect(page.getByText('경유', { exact: true })).toBeVisible()
})

test.describe('폰', () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true })

  test('손가락으로 튕기면 관성으로 굴러가고, 페이지는 따라 움직이지 않는다', async ({ page }) => {
    await openExpenseForm(page, '72가7272')
    await expect(page.locator('input[type=date]')).toHaveCount(0)
    await page.locator('#expense-date').click()

    const year = await centerOf(page, '년')
    const start = Number.parseInt((await selected(page, '년').textContent())!)
    const before = await page.evaluate<number>('scrollY')

    const touch = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: year.x, y }] })
    await send('touchStart', year.y - 40)
    for (let i = 1; i <= 6; i += 1) await send('touchMove', year.y - 40 + i * 14)
    await send('touchEnd')

    await expect.poll(async () => Number.parseInt((await selected(page, '년').textContent())!)).toBeLessThan(start - 1)
    expect(await page.evaluate<number>('scrollY')).toBe(before)
  })
})
