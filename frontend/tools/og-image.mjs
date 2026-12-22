// 공유 미리보기 그림(1200×630). frontend 에서 `node tools/og-image.mjs`
// 글꼴이 맥 시스템 글꼴이라 맥에서만 같은 그림. favicon·소개 문구를 바꾸면 다시 만들기
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const mark = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(`<!doctype html><html lang="ko"><style>
  body { margin: 0; width: 1200px; height: 630px; box-sizing: border-box; padding: 80px 88px; background: #17171a; color: #fff;
    font-family: -apple-system, 'Apple SD Gothic Neo', sans-serif; display: flex; flex-direction: column; justify-content: space-between; }
  header { display: flex; align-items: center; gap: 20px; font-size: 44px; font-weight: 600; }
  svg { width: 88px; height: 88px; }
  h1 { margin: 0; font-size: 84px; line-height: 1.2; font-weight: 700; letter-spacing: -0.04em; }
  p { margin: 0; font-size: 36px; color: #a9a9b0; }
</style><header>${mark}오도로그</header>
<h1>마지막 정비가 언제였는지,<br>다음은 언제인지.</h1>
<p>차량 정비 기록 · 주유 · 연비 차계부</p></html>`)
await page.screenshot({ path: new URL('../public/og.png', import.meta.url).pathname })
await browser.close()
