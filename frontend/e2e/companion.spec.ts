import { expect, test } from '@playwright/test'

import { errorGuard, registerVehicle, signUp, uniqueEmail } from './helpers.ts'

const guard = errorGuard()

test('소개 화면에서 꾸민 캐릭터가 가입한 계정으로 이어진다', async ({ page }) => {
  guard.watch(page)
  await page.goto('/')
  await page.getByText('내 차를 지켜볼 캐릭터').scrollIntoViewIfNeeded()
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

test('홈의 캐릭터가 지난 정비를 꺼내고, 누르면 그 종류가 골라진 폼이 열린다', async ({ page }) => {
  guard.watch(page)
  await signUp(page, uniqueEmail('nudge'))
  await registerVehicle(page, '55호5555', 30000)
  const section = page.locator('#maintenance-section')
  // 오래전 엔진오일. 6개월 주기라 지남
  await section.getByRole('button', { name: '정비 추가' }).click()
  await section.getByLabel('정비 종류', { exact: true }).selectOption('ENGINE_OIL')
  await section.getByLabel('정비 날짜').fill('2024-01-10')
  await section.getByRole('button', { name: '등록', exact: true }).click()
  await expect(section.getByLabel('정비 종류', { exact: true })).toHaveCount(0)

  await page.goto('/')
  await expect(page.getByText('엔진오일, 할 때가 지났습니다.')).toBeVisible()
  await page.getByRole('button', { name: '엔진오일 기록하기' }).click()
  const type = section.getByLabel('정비 종류', { exact: true })
  await expect(type).toHaveValue('ENGINE_OIL')
  await expect(type).toBeInViewport()
  expect(new URL(page.url()).search).toBe('')

  // 새로 고쳐도 다시 열리지 않음
  await page.reload()
  await expect(section).toBeVisible()
  await expect(type).toHaveCount(0)

  // 적고 돌아오면 급한 것이 사라짐
  await section.getByRole('button', { name: '정비 추가' }).click()
  await type.selectOption('ENGINE_OIL')
  await section.getByRole('button', { name: '등록', exact: true }).click()
  await expect(type).toHaveCount(0)
  await page.goto('/')
  await expect(page.getByText('급한 정비가 없습니다.')).toBeVisible()
  expect(guard.errors).toEqual([])
})
