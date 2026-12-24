import { expect, test, type Page } from '@playwright/test'

import { PASSWORD, errorGuard, registerVehicle, signUp, uniqueEmail } from './helpers.ts'

const guard = errorGuard()

test.beforeEach(({ page }) => {
  guard.reset()
  guard.watch(page)
})

test.afterEach(async () => {
  await guard.closeAll()
  expect(guard.errors).toEqual([])
})

/** 제목으로 카드 하나를 고름. 같은 이름의 버튼(수정·삭제)이 여러 카드에 있어서 */
function card(page: Page, title: string) {
  return page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
}

/** 서울 기준 오늘에서 n 개월 전(일은 28 이하로 — 월말 보정과 무관하게) */
function monthsAgo(n: number) {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date()).split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 - n, Math.min(d, 28)))
  return date.toISOString().slice(0, 10)
}

test('정비 이력 등록·수정·삭제, 폼을 연 채 다른 행을 고르면 그 행의 값으로 바뀐다', async ({ page }) => {
  await signUp(page, uniqueEmail('maintenance'))
  await registerVehicle(page, '11가1111', 30000)
  const history = card(page, '정비 이력')

  for (const [type, memo] of [
    ['TIRE', '타이어 A'],
    ['BATTERY', '배터리 B'],
  ]) {
    await history.getByRole('button', { name: '정비 추가' }).click()
    await page.locator('#type').selectOption(type)
    await page.locator('#description').fill(memo)
    await history.locator('button[type=submit]').click()
    await expect(page.locator('#description')).toHaveCount(0)
  }
  await expect(history.getByText('타이어 A')).toBeVisible()

  // 한 행의 수정을 연 채 다른 행의 수정 → 폼 내용이 그 행으로(B-44-1)
  await history.getByRole('listitem').filter({ hasText: '타이어 A' }).getByRole('button', { name: '수정' }).click()
  await expect(page.locator('#description')).toHaveValue('타이어 A')
  await history.getByRole('listitem').filter({ hasText: '배터리 B' }).getByRole('button', { name: '수정' }).click()
  await expect(page.locator('#description')).toHaveValue('배터리 B')

  await page.locator('#description').fill('배터리 B 교체')
  await history.locator('button[type=submit]').click()
  await expect(history.getByText('배터리 B 교체')).toBeVisible()
  // 다른 행은 그대로
  await expect(history.getByText('타이어 A')).toBeVisible()

  await history.getByRole('listitem').filter({ hasText: '타이어 A' }).getByRole('button', { name: '삭제' }).click()
  await expect(history.getByText('타이어 A')).toHaveCount(0)
})

test('주행거리를 낮추면 확인을 거쳐 정정된다 — 자릿수 오타의 유일한 복구 경로', async ({ page }) => {
  await signUp(page, uniqueEmail('odometer'))
  await registerVehicle(page, '22가2222', 500000)

  await page.locator('#odometer').fill('50000')
  await page.getByRole('button', { name: '갱신' }).click()

  await expect(page.locator('#odometer')).toHaveValue('50000')
  await expect(page.getByText('주행거리 50,000km')).toBeAttached()
})

test('다음 정비가 한 달 안이면 곧 으로 표시되고 차량 목록에도 붙는다', async ({ page }) => {
  await signUp(page, uniqueEmail('soon'))
  await registerVehicle(page, '33가3333', 30000)

  // 엔진오일 6개월 주기. 5개월 전에 갈았으면 다음은 한 달 안
  await page.getByRole('button', { name: '적기', exact: true }).click()
  await page.getByRole('group', { name: '엔진오일' }).getByRole('button', { name: '날짜 지정' }).click()
  await page.locator('#quick-date-ENGINE_OIL').fill(monthsAgo(5))
  await page.getByRole('button', { name: '저장', exact: true }).click()

  await expect(card(page, '다음 정비 시점').getByText('곧', { exact: true })).toBeVisible()
  await page.goto('/vehicles')
  await expect(page.getByText('정비 1건 곧')).toBeVisible()
})

test('홈 대시보드의 최근 활동을 누르면 그 차량으로 간다', async ({ page }) => {
  await signUp(page, uniqueEmail('home'))
  const vehicleUrl = await registerVehicle(page, '44가4444', 10000)
  await page.getByRole('button', { name: '주유 추가' }).click()
  await page.locator('#fuel-odometer').fill('10100')
  await page.locator('#fuel-liters').fill('30')
  await page.locator('#fuel-cost').fill('50000')
  await page.locator('form').filter({ has: page.locator('#fuel-odometer') }).locator('button[type=submit]').click()
  await expect(page.locator('#fuel-odometer')).toHaveCount(0)

  await page.goto('/')
  await expect(page.getByText('개요', { exact: true })).toBeVisible()
  await card(page, '최근 활동').getByRole('link').first().click()
  await expect(page).toHaveURL(vehicleUrl)
})

test('화면 아래쪽에서 다른 화면으로 가면 새 화면은 맨 위에서 열린다', async ({ page }) => {
  await signUp(page, uniqueEmail('scroll'))
  const vehicleUrl = await registerVehicle(page, '55가5555', 10000)

  await page.goto('/')
  const byVehicle = card(page, '차량별')
  await byVehicle.scrollIntoViewIfNeeded()
  expect(await page.evaluate('window.scrollY')).toBeGreaterThan(0)

  await byVehicle.getByRole('link').first().click()
  await expect(page).toHaveURL(vehicleUrl)
  // 차량 화면에만 있는 글자. 홈에도 '주행거리' 칸이 있어 그걸로는 옮겨 간 걸 모름
  await expect(page.getByText('주행거리 갱신', { exact: true })).toBeVisible()
  expect(await page.evaluate('window.scrollY')).toBe(0)
})

test('내보낸 파일을 새 계정에 가져오면 차량과 기록이 그대로 생긴다', async ({ page, browser }) => {
  await signUp(page, uniqueEmail('export'))
  await registerVehicle(page, '55가5555', 20000)
  await page.getByRole('button', { name: '적기', exact: true }).click()
  await page.getByRole('group', { name: '엔진오일' }).getByRole('button', { name: '3개월 전' }).click()
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(card(page, '다음 정비 시점').getByText('엔진오일')).toBeVisible()

  await page.goto('/me')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'JSON 내려받기' }).click(),
  ])
  const file = await download.path()

  const other = await guard.open(browser)
  await signUp(other, uniqueEmail('import'))
  await other.goto('/me')
  await other.locator('input[type=file]').setInputFiles(file)
  await expect(other.getByText('차량 1대와 기록 1건(정비 1건)을 넣었습니다.')).toBeVisible()
  await other.goto('/vehicles')
  await expect(other.getByText('55가5555')).toBeVisible()
})

test('탈퇴하면 처음 화면으로 가고 그 계정으로는 로그인할 수 없다', async ({ page }) => {
  const email = uniqueEmail('withdraw')
  await signUp(page, email)
  await page.goto('/me')
  await page.getByRole('button', { name: '회원 탈퇴' }).click()
  await page.locator('#withdraw-password').fill(PASSWORD)
  await page.getByRole('button', { name: '탈퇴하기' }).click()
  await expect(page).toHaveURL(/\/$/)

  await page.goto('/login')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: '로그인', exact: true }).last().click()
  await expect(page.getByText('이메일 또는 비밀번호가 올바르지 않습니다.')).toBeVisible()
})

test('지출을 적으면 목록과 홈의 유지비에 들어가고, 고치고 지울 수 있다', async ({ page }) => {
  await signUp(page, uniqueEmail('expense'))
  await registerVehicle(page, '55가5555', 30000)
  const expenses = card(page, '기타 지출')

  await expenses.getByRole('button', { name: '지출 추가' }).click()
  await page.locator('#expense-category').selectOption('INSURANCE')
  await page.locator('#expense-amount').fill('900000')
  await page.locator('#expense-memo').fill('연간 보험')
  await expenses.locator('button[type=submit]').click()
  await expect(expenses.getByText('연간 보험')).toBeVisible()
  await expect(expenses.getByText('900,000원')).toBeVisible()

  await expenses.getByRole('listitem').filter({ hasText: '연간 보험' }).getByRole('button', { name: '수정' }).click()
  await expect(page.locator('#expense-amount')).toHaveValue('900000')
  await page.locator('#expense-amount').fill('950000')
  await expenses.locator('button[type=submit]').click()
  await expect(expenses.getByText('950,000원')).toBeVisible()

  // 홈 유지비 칸의 구성에 기타로
  await page.goto('/')
  await expect(page.getByText('정비 0 · 주유 0 · 기타 950,000')).toBeVisible()

  await page.goBack()
  await expenses.getByRole('listitem').filter({ hasText: '연간 보험' }).getByRole('button', { name: '삭제' }).click()
  await expect(expenses.getByText('연간 보험')).toHaveCount(0)
})

/** 오늘에서 days 뒤의 YYYY-MM-DD(브라우저와 같은 지역 시각) */
function daysFromToday(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

test('일정은 마감이 가까우면 곧이 붙고, 했음이 다음 마감으로 넘기거나 한 번뿐이면 지운다', async ({ page }) => {
  await signUp(page, uniqueEmail('renewal'))
  await registerVehicle(page, '66가6666', 30000)
  const renewals = card(page, '날짜로 돌아오는 일')

  await renewals.getByRole('button', { name: '일정 추가' }).click()
  await page.locator('#renewal-kind').selectOption('INSURANCE')
  await expect(page.locator('#renewal-repeat')).toHaveValue('12')
  await page.locator('#renewal-due').fill(daysFromToday(10))
  await renewals.locator('button[type=submit]').click()
  const insurance = renewals.getByRole('listitem').filter({ hasText: '보험 만기' })
  await expect(insurance.getByText('곧', { exact: true })).toBeVisible()

  // 홈에도 같은 일정
  await page.goto('/')
  await expect(card(page, '다가오는 일정').getByText('보험 만기')).toBeVisible()
  await page.goBack()

  // 12개월 뒤로 넘어가 곧이 사라짐
  await insurance.getByRole('button', { name: /했음/ }).click()
  // 1년 안팎이라 개월로(홈 다가오는 정비와 같은 단위)
  await expect(insurance.getByText(/^1[12]개월 남음$/)).toBeVisible()
  await expect(insurance.getByText('곧', { exact: true })).toHaveCount(0)

  // 한 번뿐인 일은 묻고 나서 사라짐(확인 창은 errorGuard 가 누름)
  await renewals.getByRole('button', { name: '일정 추가' }).click()
  await page.locator('#renewal-kind').selectOption('OTHER')
  await page.locator('#renewal-name').fill('리스 만기')
  await page.locator('#renewal-repeat').fill('')
  await page.locator('#renewal-due').fill(daysFromToday(400))
  await renewals.locator('button[type=submit]').click()
  const lease = renewals.getByRole('listitem').filter({ hasText: '리스 만기' })
  await expect(lease.getByText('한 번')).toBeVisible()
  await lease.getByRole('button', { name: /했음/ }).click()
  await expect(lease).toHaveCount(0)

  await insurance.getByRole('button', { name: /삭제/ }).click()
  await expect(insurance).toHaveCount(0)
})

test('내가 만든 정비 종류로 기록하면 다음 정비에 그 주기로 들어가고, 종류를 지우면 기록은 기타로 남는다', async ({ page }) => {
  await signUp(page, uniqueEmail('service-type'))
  const vehicleUrl = await registerVehicle(page, '77가7777', 30000)

  await page.goto('/me')
  const types = page.locator('#service-types')
  await types.getByRole('button', { name: '종류 추가' }).click()
  await page.locator('#service-type-name').fill('블랙박스 점검')
  await page.locator('#service-type-months').fill('12')
  await types.locator('button[type=submit]').click()
  await expect(types.getByText('12개월마다')).toBeVisible()

  await page.goto(vehicleUrl)
  const history = card(page, '정비 이력')
  await history.getByRole('button', { name: '정비 추가' }).click()
  await page.locator('#type').selectOption({ label: '블랙박스 점검' })
  await page.locator('#description').fill('메모리 카드 교체')
  await history.locator('button[type=submit]').click()
  await expect(history.getByRole('listitem').filter({ hasText: '블랙박스 점검' })).toBeVisible()

  // 다음 정비에 만든 종류의 주기로. 주기는 차량이 아니라 내 정보에서
  const next = card(page, '다음 정비 시점')
  await expect(next.getByText('블랙박스 점검')).toBeVisible()
  await next.getByRole('link', { name: /블랙박스 점검 주기/ }).click()
  await expect(page).toHaveURL(/\/me#service-types$/)

  // 지우면 기록은 남고 이름은 메모로(확인 창은 errorGuard 가 누름)
  await types.getByRole('button', { name: '블랙박스 점검 삭제' }).click()
  // 빈 목록 안내의 예시에도 같은 이름이 있어 목록 줄로 봄
  await expect(types.getByRole('listitem')).toHaveCount(0)
  await page.goto(vehicleUrl)
  await expect(history.getByText('블랙박스 점검 · 메모리 카드 교체')).toBeVisible()
  await expect(next.getByText('블랙박스 점검')).toHaveCount(0)
})

test('전기차는 충전을 kWh 로 적고, 완충 두 번 사이의 전비를 연비와 따로 낸다', async ({ page }) => {
  await signUp(page, uniqueEmail('electric'))
  await page.goto('/vehicles/new')
  await page.locator('#plateNumber').fill('66가6666')
  await page.locator('#manufacturer').fill('기아')
  await page.locator('#modelName').fill('EV6')
  await page.locator('#modelYear').fill('2023')
  await page.locator('#odometer').fill('10000')
  await page.locator('#powertrain').click()
  await page.getByRole('listbox', { name: '동력' }).press('ArrowDown')
  await expect(page.locator('#powertrain')).toContainText('전기')
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect(page).toHaveURL(/\/vehicles\/[A-Za-z0-9]{12}$/)

  const charges = card(page, '충전 기록')
  for (const odometer of ['10100', '10300']) {
    await charges.getByRole('button', { name: '충전 추가' }).click()
    await page.locator('#fuel-odometer').fill(odometer)
    await page.locator('#fuel-liters').fill('40')
    await page.locator('#fuel-cost').fill('12000')
    await charges.locator('button[type=submit]').click()
    await expect(page.locator('#fuel-odometer')).toHaveCount(0)
  }

  // 200km ÷ 40kWh. 연비 카드는 없음
  await expect(charges.getByText('40.00 kWh')).toHaveCount(2)
  await expect(card(page, '전비').getByText('5.00', { exact: true })).toBeVisible()
  await expect(card(page, '연비')).toHaveCount(0)

  await page.goto('/')
  await expect(page.getByText('5.0 km/kWh')).toBeVisible()
  await expect(card(page, '최근 활동').getByText('충전').first()).toBeVisible()
})

test('지출에 영수증 사진을 붙이면 JPEG 로 올라가 행에 표시되고, 지우면 사라지며, 기록을 지우면 함께 지워진다', async ({ page }) => {
  await signUp(page, uniqueEmail('photo'))
  await registerVehicle(page, '66가6666', 30000)
  const expenses = card(page, '기타 지출')

  await expenses.getByRole('button', { name: '지출 추가' }).click()
  // 등록 폼에서는 붙일 기록이 아직 없음
  await expect(expenses.getByText('사진은 저장한 뒤 기록을 열어 붙일 수 있습니다.')).toBeVisible()
  await page.locator('#expense-amount').fill('12000')
  await page.locator('#expense-memo').fill('세차 영수증')
  await expenses.locator('button[type=submit]').click()
  const row = expenses.getByRole('listitem').filter({ hasText: '세차 영수증' })
  await expect(row).toBeVisible()

  await row.getByRole('button', { name: '수정' }).click()
  // 1×1 PNG. 화면이 캔버스로 JPEG 로 다시 그려 보냄(서버는 JPEG 만 받음)
  const uploaded = page.waitForResponse((response) => response.url().endsWith('/photos') && response.request().method() === 'POST')
  await expenses.locator('input[type=file]').setInputFiles({
    name: 'receipt.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  })
  expect((await uploaded).status()).toBe(201)
  await expect(expenses.getByRole('button', { name: '사진 1 크게 보기' }).locator('img')).toBeVisible()
  await expect(row.getByLabel('사진 1장')).toBeVisible()

  // 다시 열어도 남아 있음
  await page.reload()
  await expect(row.getByLabel('사진 1장')).toBeVisible()

  // 사진만 지우기
  await row.getByRole('button', { name: '수정' }).click()
  await expenses.getByRole('button', { name: '사진 지우기 1' }).click()
  await expect(expenses.getByRole('button', { name: '사진 1 크게 보기' })).toHaveCount(0)
  await expect(row.getByLabel('사진 1장')).toHaveCount(0)

  // 다시 붙이고 기록째 지우기 — 사진 목록에서도 빠짐
  await expenses.locator('input[type=file]').setInputFiles({
    name: 'receipt.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  })
  await expect(row.getByLabel('사진 1장')).toBeVisible()
  await expenses.getByRole('button', { name: '취소' }).click()
  const photosAfterDelete = page.waitForResponse(
    (response) => response.url().endsWith('/photos') && response.request().method() === 'GET',
  )
  await row.getByRole('button', { name: '삭제' }).click()
  await expect(expenses.getByText('세차 영수증')).toHaveCount(0)
  expect(await (await photosAfterDelete).json()).toEqual([])
})
