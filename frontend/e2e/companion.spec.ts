import { expect, test } from '@playwright/test'

import { errorGuard, signUp, uniqueEmail } from './helpers.ts'

const guard = errorGuard()

test('소개 화면에서 꾸민 캐릭터가 가입한 계정으로 이어진다', async ({ page }) => {
  guard.watch(page)
  await page.goto('/')
  await page.getByText('나만의 캐릭터로 꾸미세요').scrollIntoViewIfNeeded()
  // 진짜 라디오는 화면에서 숨겨져 있어 이름표를 누름
  await page.getByTitle('고양이').click()
  await page.getByTitle('주황').click()
  await expect(page.getByRole('radio', { name: '고양이' })).toBeChecked()

  await signUp(page, uniqueEmail('companion'))
  await page.goto('/me')
  await expect(page.getByRole('radio', { name: '고양이' })).toBeChecked()
  await expect(page.getByRole('radio', { name: '주황' })).toBeChecked()
  expect(guard.errors).toEqual([])
})
