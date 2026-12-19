import { expect, test, type Browser } from '@playwright/test'

import { PASSWORD, emailChangeLink, errorGuard, registerVehicle, requestSignUp, signUp, signUpLink, uniqueEmail } from './helpers.ts'

// 확인 창은 전부 "확인". 취소 경로는 각 테스트에서 따로
// 콘솔 오류·처리 안 된 예외가 하나라도 나면 실패(확인 목록 A-3 "콘솔에 빨간 줄이 새로 생기지 않는다")
const guard = errorGuard()

test.beforeEach(({ page }) => {
  guard.reset()
  guard.watch(page)
})

test.afterEach(async () => {
  await guard.closeAll()
  expect(guard.errors).toEqual([])
})

test('가입 → 차량 등록 → 기억나는 정비 → 주유 두 번으로 첫 연비', async ({ page }) => {
  await signUp(page, uniqueEmail('core'))
  await expect(page.getByText('아직 등록된 차량이 없습니다')).toBeVisible()

  await registerVehicle(page, '12가3456', 45000)
  // 히어로 주행거리가 0 이 아니라 적은 값
  await expect(page.getByText('45,000').first()).toBeVisible()
  await expect(page.getByText('4단계 중 1단계 완료')).toBeVisible()

  // 엔진오일 6개월 전 → 주기 6개월이라 바로 지남
  await page.getByRole('button', { name: '적기', exact: true }).click()
  await page.getByRole('group', { name: '엔진오일' }).getByRole('button', { name: '6개월 전' }).click()
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('지남', { exact: true })).toBeVisible()
  await expect(page.getByText('4단계 중 2단계 완료')).toBeVisible()

  // 첫 주유는 기준점, 두 번째에서 500km ÷ 25L = 20.00 km/L
  for (const [odometer, liters, cost] of [
    [45100, '30', '50000'],
    [45600, '25', '45000'],
  ]) {
    // 맨 위 '새 기록 적기' 버튼이 아래 주유 카드의 폼을 연다(카드의 '주유 추가'는 records.spec 이 씀)
    await page.getByRole('button', { name: '주유 기록하기' }).click()
    await expect(page.locator('#fuel-odometer')).toBeFocused()
    await page.locator('#fuel-odometer').fill(String(odometer))
    await page.locator('#fuel-liters').fill(liters as string)
    await page.locator('#fuel-cost').fill(cost as string)
    await page.locator('form').filter({ has: page.locator('#fuel-odometer') }).locator('button[type=submit]').click()
    await expect(page.locator('#fuel-odometer')).toHaveCount(0)
  }
  await expect(page.getByText(/20\.00/).first()).toBeVisible()
  // 주유가 차량 주행거리를 따라 올림
  await expect(page.getByText('45,600').first()).toBeVisible()

  // 홈 맨 위에서 지난 엔진오일이 보이고, 누르면 그 차로
  await page.goto('/')
  const upcoming = page.locator('[data-slot=card]').filter({ hasText: '다가오는 정비' })
  await expect(upcoming.getByRole('link').first()).toContainText('엔진오일')
  await expect(upcoming.getByRole('link').first()).toContainText('지남')
  await upcoming.getByRole('link').first().click()
  await expect(page).toHaveURL(/\/vehicles\/[A-Za-z0-9]{12}$/)
})

test('남의 차량은 404 와 같은 화면 — 존재 여부를 알려주지 않는다', async ({ browser }) => {
  const owner = await guard.open(browser)
  await signUp(owner, uniqueEmail('owner'))
  const url = await registerVehicle(owner, '34나5678', 1000)

  const stranger = await guard.open(browser)
  await signUp(stranger, uniqueEmail('stranger'))
  await stranger.goto(url)
  await expect(stranger.getByText('존재하지 않는 차량입니다.')).toBeVisible()
  // 목록에도 안 보임
  await stranger.goto('/vehicles')
  await expect(stranger.getByText('아직 등록된 차량이 없습니다')).toBeVisible()
})

test('로그아웃하면 보호된 화면은 로그인으로, 다시 로그인하면 가려던 곳으로', async ({ page }) => {
  const email = uniqueEmail('logout')
  await signUp(page, email)
  await page.getByRole('button', { name: '로그아웃' }).click()

  await page.goto('/vehicles')
  await expect(page).toHaveURL(/\/login$/)
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: '로그인', exact: true }).last().click()
  await expect(page).toHaveURL(/\/vehicles$/)
})

test('로그아웃 요청이 실패하면 알리고 로그인 상태를 그대로 둔다 — 서버 세션이 남아 있어서', async ({ page }) => {
  await signUp(page, uniqueEmail('logout-fail'))
  await page.route('**/api/users/logout', (route) => route.abort())
  await guard.answerDialogsByHand(page)
  await page.getByRole('button', { name: '로그아웃' }).click()
  const alerted = page.getByRole('alertdialog')
  await expect(alerted).toContainText('로그아웃하지 못했습니다')
  await alerted.getByRole('button', { name: '확인' }).click()
  await expect(alerted).toHaveCount(0)

  await expect(page).toHaveURL(/\/vehicles$/)
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible()
})

test('다른 기기에서 비밀번호를 바꾸면 이 기기는 이유와 함께 로그인 화면으로', async ({ page, browser }) => {
  const email = uniqueEmail('session-ended')
  await signUp(page, email)

  const other = await guard.open(browser)
  await other.goto('/login')
  await other.locator('#email').fill(email)
  await other.locator('#password').fill(PASSWORD)
  await other.getByRole('button', { name: '로그인', exact: true }).last().click()
  await expect(other).toHaveURL(/\/vehicles$/)
  await other.goto('/me')
  await other.locator('#current-password').fill(PASSWORD)
  await other.locator('#new-password').fill('newpassword1234')
  await other.locator('#confirm-password').fill('newpassword1234')
  await other.getByRole('button', { name: '비밀번호 변경' }).click()
  await expect(other.getByText('비밀번호를 변경했습니다.')).toBeVisible()

  // 이 기기의 다음 요청이 401. 새로 불러오면 첫 /me 가 비로그인으로 보므로 화면 안에서 이동
  // 내 정보 화면이 열리며 정비 종류를 읽는 요청이 그 401
  await page.getByRole('button', { name: 'e2e' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('로그인이 끝났습니다.', { exact: false })).toBeVisible()
})

/** 다른 기기에서 비밀번호를 바꿔 page 의 세션을 끊음 */
async function changePasswordElsewhere(browser: Browser, email: string) {
  const device = await guard.open(browser)
  await device.goto('/login')
  await device.locator('#email').fill(email)
  await device.locator('#password').fill(PASSWORD)
  await device.getByRole('button', { name: '로그인', exact: true }).last().click()
  await expect(device).toHaveURL(/\/vehicles$/)
  await device.goto('/me')
  await device.locator('#current-password').fill(PASSWORD)
  await device.locator('#new-password').fill('newpassword1234')
  await device.locator('#confirm-password').fill('newpassword1234')
  await device.getByRole('button', { name: '비밀번호 변경' }).click()
  await expect(device.getByText('비밀번호를 변경했습니다.')).toBeVisible()
}

test('세션이 끊긴 차량 화면에서 다른 계정으로 로그인하면 앞 계정의 차량 주소가 아니라 목록으로', async ({ page, browser }) => {
  const otherEmail = uniqueEmail('session-other')
  const second = await guard.open(browser)
  await signUp(second, otherEmail)

  const email = uniqueEmail('session-owner')
  await signUp(page, email)
  const vehicleUrl = await registerVehicle(page, '78라1234', 1000)
  await changePasswordElsewhere(browser, email)

  // 차량 상세에서 다음 요청이 401
  expect(page.url()).toBe(vehicleUrl)
  await page.locator('#odometer').fill('1500')
  await page.getByRole('button', { name: '갱신', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.locator('#email').fill(otherEmail)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: '로그인', exact: true }).last().click()
  // 앞 계정의 차량 주소면 "찾을 수 없음"
  await expect(page).toHaveURL(/\/vehicles$/)
})

test('세션 끊김 안내는 한 번만 — 로그인하지 않고 나갔다가 보호된 화면으로 가면 다시 뜨지 않는다', async ({ page, browser }) => {
  const email = uniqueEmail('session-once')
  await signUp(page, email)
  await changePasswordElsewhere(browser, email)

  await page.getByRole('button', { name: 'e2e' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('로그인이 끝났습니다.', { exact: false })).toBeVisible()

  // 새로고침 없이 앱 안에서 이동(새로고침하면 상태가 원래 지워짐)
  await page.getByRole('link', { name: '오도로그' }).first().click()
  await page.evaluate("window.history.pushState({}, '', '/vehicles'); window.dispatchEvent(new PopStateEvent('popstate'))")
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('로그인이 끝났습니다.', { exact: false })).toHaveCount(0)
})

test('새로고침해도 로그인이 유지된다 — 세션은 DB 에 있다', async ({ page }) => {
  await signUp(page, uniqueEmail('reload'))
  await page.reload()
  await expect(page).toHaveURL(/\/vehicles$/)
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible()
  const cookies = await page.context().cookies()
  expect(cookies.map((cookie) => cookie.name)).toContain('JSESSIONID')
})

test('가입 링크는 한 번만 쓴다 — 쓴 링크를 다른 브라우저에서 다시 열면 다시 가입하기로 안내', async ({ page, browser }) => {
  const email = uniqueEmail('link-once')
  await signUp(page, email)
  const link = await signUpLink(email)

  const other = await guard.open(browser)
  await other.goto(link)
  // 주소창에서 토큰을 지움. 새로고침에는 남음
  await expect(other).toHaveURL(/\/signup\/complete$/)
  await other.locator('#password').fill(PASSWORD)
  await other.locator('#confirm-password').fill(PASSWORD)
  await other.locator('#nickname').fill('again')
  await other.getByRole('button', { name: '가입 완료' }).click()

  await expect(other.getByText('가입 링크가 만료되었거나 이미 사용되었습니다. 다시 가입해 주세요.')).toBeVisible()
  await expect(other.getByText('다시 가입하기')).toBeVisible()
})

test('이미 가입된 주소로 가입해도 처음과 같은 안내다 — 가입 여부를 화면으로 알리지 않는다', async ({ page }) => {
  const email = uniqueEmail('taken')
  await signUp(page, email)
  await page.getByRole('button', { name: '로그아웃' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await requestSignUp(page, email)
  await expect(page.getByText(`${email} 로 가입 링크를 보냈습니다.`, { exact: false })).toBeVisible()
})

test('헤더의 지구본으로 언어를 고른다 — 로그인 전에는 브라우저에, 가입하면 계정에, 로그인 뒤에는 계정 설정에 바로', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '언어 · Language: 한국어' }).click()
  await page.getByRole('menuitemradio', { name: 'English' }).click()
  await expect(page.getByRole('banner').getByText('Log in')).toBeVisible()

  // 고른 언어는 브라우저에 남음. 브라우저 언어(ko-KR)보다 우선
  await page.reload()
  await expect(page.getByRole('banner').getByText('Log in')).toBeVisible()

  // 가입 화면·링크 화면이 영어, 계정 설정도 영어로 저장
  await signUp(page, uniqueEmail('guest-en'))
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()

  // 로그인 뒤에도 같은 자리. 고르면 계정 설정에 저장돼 새로고침해도 유지
  await page.getByRole('button', { name: 'Language · 언어: English' }).click()
  await page.getByRole('menuitemradio', { name: '한국어' }).click()
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible()
  await page.goto('/me')
  await expect(page.locator('#language')).toHaveValue('KO')
})

test('로그인한 채 가입·로그인 주소를 열면 폼 대신 목록으로 — 가입하면 말없이 계정이 바뀌어서', async ({ page }) => {
  await signUp(page, uniqueEmail('guest-only'))

  // 주소창 입력처럼 새로 읽기. 세션 복구 중에도 폼이 보이지 않아야 함
  for (const path of ['/signup', '/login']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/vehicles$/)
    await expect(page.locator('#password')).toHaveCount(0)
  }
})

test('이메일 주소를 바꾸면 새 주소로만 로그인되고 다른 기기의 로그인은 끊긴다', async ({ page, browser }) => {
  const oldEmail = uniqueEmail('email-old')
  const newEmail = uniqueEmail('email-new')
  await signUp(page, oldEmail)

  // 같은 계정으로 로그인한 다른 기기
  const other = await guard.open(browser)
  await other.goto('/login')
  await other.locator('#email').fill(oldEmail)
  await other.locator('#password').fill(PASSWORD)
  await other.getByRole('button', { name: '로그인', exact: true }).last().click()
  await expect(other).toHaveURL(/\/vehicles$/)

  await page.goto('/me')
  await page.locator('#new-email').fill(newEmail)
  await page.locator('#email-current-password').fill(PASSWORD)
  await page.getByRole('button', { name: '확인 링크 보내기' }).click()
  await expect(page.getByRole('status').filter({ hasText: newEmail })).toBeVisible()
  // 링크를 열기 전에는 그대로
  await expect(page.locator('#email')).toHaveValue(oldEmail)

  // 링크는 열기만 해서는 안 바뀌고 버튼을 눌러야
  await page.goto(await emailChangeLink(newEmail))
  await page.getByRole('button', { name: '주소 바꾸기' }).click()
  await page.getByText('내 정보로').click()
  await expect(page.locator('#email')).toHaveValue(newEmail)

  // 다른 기기는 다음 요청에서 로그인 화면으로
  await other.goto('/vehicles')
  await expect(other).toHaveURL(/\/login$/)
  await other.locator('#email').fill(oldEmail)
  await other.locator('#password').fill(PASSWORD)
  await other.getByRole('button', { name: '로그인', exact: true }).last().click()
  await expect(other.getByText('이메일 또는 비밀번호가 올바르지 않습니다.')).toBeVisible()
  await other.locator('#email').fill(newEmail)
  await other.getByRole('button', { name: '로그인', exact: true }).last().click()
  await expect(other).toHaveURL(/\/vehicles$/)
})

test('현재 비밀번호를 틀려도 로그아웃되지 않는다', async ({ page }) => {
  await signUp(page, uniqueEmail('password'))
  await page.goto('/me')
  await page.locator('#current-password').fill('wrong-password')
  await page.locator('#new-password').fill('newpassword1234')
  await page.locator('#confirm-password').fill('newpassword1234')
  await page.getByRole('button', { name: '비밀번호 변경' }).click()

  await expect(page.getByText('현재 비밀번호가 올바르지 않습니다.')).toBeVisible()
  await expect(page).toHaveURL(/\/me$/)
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible()
})

test('차량을 지우면 확인 뒤 목록에서 사라진다', async ({ page }) => {
  await signUp(page, uniqueEmail('delete'))
  await registerVehicle(page, '56다7890', 2000)
  await page.getByRole('button', { name: '차량 삭제' }).click()

  await expect(page).toHaveURL(/\/vehicles$/)
  await expect(page.getByText('아직 등록된 차량이 없습니다')).toBeVisible()
})

test('같은 탭에서 다른 계정으로 바꿔 로그인하면 앞 계정의 차량이 캐시로 보이지 않는다', async ({ browser, page }) => {
  // 두 번째 계정은 다른 탭에서 미리 가입
  const otherEmail = uniqueEmail('switch-b')
  const other = await guard.open(browser)
  await signUp(other, otherEmail)

  await signUp(page, uniqueEmail('switch-a'))
  const url = await registerVehicle(page, '56다7890', 2000)
  await expect(page.getByText('56다7890').first()).toBeVisible()

  // 새로고침 없이 로그아웃 → 로그인. 페이지를 다시 읽으면 캐시가 저절로 비어 확인이 안 된다
  await page.getByRole('button', { name: '로그아웃' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.locator('#email').fill(otherEmail)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: '로그인', exact: true }).last().click()

  // 직접 로그아웃하면 앞 계정의 차량 주소를 기억하지 않음. 다른 계정이 남의 주소에서 "없는 차량"을 보지 않게
  await expect(page).toHaveURL(/\/vehicles$/)
  await expect(page.getByText('아직 등록된 차량이 없습니다')).toBeVisible()

  // 앞 계정의 차량 주소로 화면 안 이동. 차량 응답을 늦춰 두면 캐시가 남았을 때 그동안 앞 계정의 차량이 보인다
  const vehicleApi = new RegExp(`/api/vehicles/${new URL(url).pathname.split('/').pop()}$`)
  await page.route(vehicleApi, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000))
    await route.continue()
  })
  // 라우터가 듣는 popstate 로 이동. e2e 타입에는 DOM 이 없어 문자열로
  await page.evaluate(`history.pushState(null, '', '${new URL(url).pathname}'); dispatchEvent(new PopStateEvent('popstate'))`)
  await expect(page).toHaveURL(url)
  // 늦춘 응답이 오기 전. 이 사이에 보이는 것은 캐시뿐
  // 재시도하는 단언은 늦춘 응답이 오면 통과해 버리므로 지금 한 번만 센다
  await page.waitForTimeout(1000)
  expect(await page.getByText('56다7890').count()).toBe(0)

  await expect(page.getByText('존재하지 않는 차량입니다.')).toBeVisible()
  await expect(page.getByText('56다7890')).toHaveCount(0)
})
