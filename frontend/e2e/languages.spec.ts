import { expect, test } from '@playwright/test'

import { errorGuard, signUp, uniqueEmail } from './helpers.ts'

// 일본어·중국어. 두 사전은 첫 번들 밖이라 고를 때 받아 온다
const guard = errorGuard()

test.beforeEach(({ page }) => {
  guard.reset()
  guard.watch(page)
})

test.afterEach(async () => {
  await guard.closeAll()
  expect(guard.errors).toEqual([])
})

test.describe('일본 브라우저', () => {
  test.use({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })

  test('가입하면 화면이 일본어이고 통화는 엔이다', async ({ page }) => {
    await signUp(page, uniqueEmail('japanese'), 'ドライバー')

    await expect(page.getByText('最初の車両を登録する').first()).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja')

    await page.goto('/me')
    await expect(page.locator('#currency')).toHaveValue('JPY')
    await expect(page.locator('#language')).toHaveValue('JA')
  })
})

test('로그인 전 지구본에서 중국어를 고르면 바로 바뀌고 새로고침해도 남는다', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Language/ }).click()
  await page.getByRole('menuitemradio', { name: '简体中文' }).click()

  await expect(page.getByText('不再错过。')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh')

  await page.reload()
  await expect(page.getByText('不再错过。')).toBeVisible()
})
