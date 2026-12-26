import { expect, test } from '@playwright/test'

import { errorGuard, registerVehicle, signUp, uniqueEmail } from './helpers.ts'

const guard = errorGuard()

test('모델명을 적으면 그 종류의 차가 그려지고, 돌아가고, 고른 종류가 남는다', async ({ page }) => {
  guard.watch(page)
  await signUp(page, uniqueEmail('car'))
  await page.goto('/vehicles/new')
  await expect(page.getByText('모델명을 적으면 차가 나타납니다.')).toBeVisible()

  await page.locator('#modelName').fill('쏘렌토')
  const suv = page.getByRole('img', { name: /^SUV/ })
  // 캔버스가 붙었다 = 셰이더가 만들어졌다. 못 만들면 자리째 사라짐
  await expect(suv.locator('canvas')).toBeVisible()
  await page.locator('#modelName').fill('아반떼')
  await expect(page.getByRole('img', { name: /^세단/ })).toBeVisible()

  // 색을 고르면 그림이 바뀜
  const sedan = page.getByRole('img', { name: /^세단/ })
  const plain = await sedan.screenshot()
  await page.getByTitle('빨강').click()
  await expect(page.getByRole('img', { name: /^세단, 빨강/ })).toBeVisible()
  await expect.poll(async () => (await sedan.screenshot()).equals(plain)).toBe(false)

  // 색상판에서 고른 색도 그림에. 저장한 뒤 다시 열어도 그 색
  const red = await sedan.screenshot()
  await page.getByLabel('색상판에서 고르기').fill('#1f8a8c')
  await expect(page.getByRole('img', { name: /^세단, 직접 고른 색/ })).toBeVisible()
  await expect.poll(async () => (await sedan.screenshot()).equals(red)).toBe(false)

  // 카니발은 승합차. 저장하지 않아도 모델명으로 보임
  await registerVehicle(page, '88하8888', 1000)
  const van = page.getByRole('img', { name: /^승합차/ })
  await expect(van.locator('canvas')).toBeVisible()
  const before = await van.screenshot()
  await van.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await van.screenshot()).equals(before)).toBe(false)

  // 직접 고르면 다시 열어도 그대로
  await page.getByRole('button', { name: '수정', exact: true }).first().click()
  await page.locator('#edit-body-type').click()
  const wheel = page.getByRole('listbox', { name: '차 종류' })
  await wheel.focus()
  await page.keyboard.press('End')
  await expect(page.locator('#edit-body-type')).toContainText('트럭')
  await page.getByLabel('색상판에서 고르기').fill('#1f8a8c')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('img', { name: /^트럭/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('img', { name: /^트럭, 직접 고른 색/ }).locator('canvas')).toBeVisible()
  expect(guard.errors).toEqual([])
})
