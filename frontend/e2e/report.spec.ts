import { expect, test } from '@playwright/test'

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

test('차량 상세에서 해를 골라 연간 리포트를 열고, 다크 모드여도 흰 종이의 PDF 로 저장된다', async ({ page }) => {
  await signUp(page, uniqueEmail('report'))
  const vehicleUrl = await registerVehicle(page, '12가3456', 30000)
  const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric' }).format(new Date())

  // 기록이 없어도 열린다
  await page.goto(`${vehicleUrl}/report`)
  await expect(page.getByText(`${year}년에 적은 기록이 없습니다.`)).toBeVisible()

  await page.goto(vehicleUrl)
  const history = page.locator('#maintenance-section')
  await history.getByRole('button', { name: '정비 추가' }).click()
  await page.locator('#type').selectOption('ENGINE_OIL')
  await page.locator('#cost').fill('80000')
  await history.locator('button[type=submit]').click()
  await expect(page.locator('#cost')).toHaveCount(0)

  await page.getByRole('link', { name: `${year}년 리포트 보기` }).click()
  await expect(page).toHaveURL(new RegExp(`/report\\?year=${year}$`))
  await expect(page.getByRole('heading', { level: 1, name: `${year}년 차량 리포트` })).toBeVisible()
  await expect(page.getByRole('cell', { name: '엔진오일' })).toBeVisible()

  // 폰 폭에서도 금액이 가로 스크롤 없이 보임
  await page.setViewportSize({ width: 360, height: 740 })
  await expect
    .poll(async () => {
      const box = await page.getByRole('cell', { name: '80,000원' }).boundingBox()
      return box === null ? Infinity : box.x + box.width
    })
    .toBeLessThanOrEqual(360)
  await page.setViewportSize({ width: 1280, height: 720 })

  const body = page.locator('body')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(body).toHaveCSS('background-color', 'rgb(23, 23, 26)')

  await page.emulateMedia({ media: 'print', colorScheme: 'dark' })
  await expect(body).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  // 조작하는 것은 종이에 없음
  await expect(page.getByRole('button', { name: 'PDF로 저장' })).toBeHidden()
  await expect(page.locator('#report-year')).toBeHidden()
  await expect(page.locator('header').first()).toBeHidden()
  await expect(page.getByRole('cell', { name: '엔진오일' })).toBeVisible()

  const pdf = await page.pdf({ format: 'A4' })
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  // 화면 배경의 결이 그림으로 구워져 들어가면 수 MB
  expect(pdf.length).toBeLessThan(1_000_000)
})
