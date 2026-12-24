// 검색 로봇이 읽을 HTML 만들기. `npm run build` 가 vite build 뒤에 부름
// 공개 화면(소개 네 언어·약관·방침·안내 글)을 실제 앱으로 그려 본문까지 담고, 나머지 화면용 빈 껍데기는 app.html 로
// 브라우저 없이 jsdom 위에서 그림. 서버(CI)에서도 같은 결과가 나오게
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { JSDOM } from 'jsdom'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = (name) => `${root}dist/${name}`
const SITE = 'https://odolog.dev'

const PAGES = [
  { path: '/', file: 'index.html', browser: 'ko-KR', locale: 'ko_KR' },
  { path: '/en', file: 'en.html', browser: 'en-US', locale: 'en_US' },
  { path: '/ja', file: 'ja.html', browser: 'ja-JP', locale: 'ja_JP' },
  { path: '/zh', file: 'zh.html', browser: 'zh-CN', locale: 'zh_CN' },
  { path: '/privacy', file: 'privacy.html', browser: 'ko-KR', locale: 'ko_KR' },
  { path: '/terms', file: 'terms.html', browser: 'ko-KR', locale: 'ko_KR' },
  ...['car-log', 'maintenance-intervals', 'fuel-economy'].map((name) => ({
    path: `/guide/${name}`,
    file: `guide/${name}.html`,
    browser: 'ko-KR',
    locale: 'ko_KR',
  })),
]

const shell = readFileSync(dist('index.html'), 'utf8')
if (!shell.includes('<div id="root"></div>')) throw new Error('dist/index.html 이 이미 그려져 있음. vite build 부터')

/** 화면을 그리는 데 필요한 브라우저 전역. 나머지는 jsdom 것 */
function installGlobals(window, browser) {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.scrollTo = () => {}
  // 비로그인 방문자
  window.fetch = async () =>
    new Response('{"code":"UNAUTHENTICATED","message":""}', { status: 401, headers: { 'content-type': 'application/json' } })
  Object.defineProperty(window.navigator, 'language', { value: browser, configurable: true })
  const names = ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'fetch', 'matchMedia', 'history', 'location',
    'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'DocumentFragment', 'ShadowRoot', 'SVGElement', 'HTMLInputElement', 'HTMLIFrameElement']
  for (const name of names) {
    Object.defineProperty(globalThis, name, { value: name === 'window' ? window : window[name], configurable: true, writable: true })
  }
  globalThis.getComputedStyle = window.getComputedStyle.bind(window)
  globalThis.requestAnimationFrame = (callback) => setTimeout(() => callback(performance.now()), 0)
  globalThis.cancelAnimationFrame = clearTimeout
}

async function draw(page) {
  const dom = new JSDOM(shell.replace(/<script[\s\S]*?<\/script>/g, ''), { url: SITE + page.path, pretendToBeVisual: true })
  installGlobals(dom.window, page.browser)
  // 화면마다 새 서버. 모듈에 남은 상태(받아 둔 사전, 첫 화면 판정)가 다음 화면으로 넘어가지 않게
  const server = await createServer({
    root,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    plugins: [
      {
        // 캐릭터는 캔버스라 HTML 에 담을 것이 없음
        name: 'no-companion',
        enforce: 'pre',
        resolveId: (id) => (id === 'bot-avatars' ? '\0no-companion' : null),
        load: (id) => (id === '\0no-companion' ? 'export const BotAvatar = () => null' : null),
      },
    ],
  })
  try {
    await server.ssrLoadModule('/src/main.tsx')
    // 세션 확인·사전·화면 조각이 다 온 뒤. h1 이 뜨고 0.3초 동안 안 바뀌면 끝
    const app = dom.window.document.getElementById('root')
    const deadline = Date.now() + 15_000
    for (let before = '', still = 0; still < 3; ) {
      if (Date.now() > deadline) throw new Error(`${page.path} 를 그리지 못함`)
      await new Promise((resolve) => setTimeout(resolve, 100))
      const now = app.innerHTML
      still = now === before && app.querySelector('h1') !== null ? still + 1 : 0
      before = now
    }
    return dom.window.document
  } finally {
    await server.close()
  }
}

/** 검색이 읽는 사이트 정보(schema.org). 실행되는 스크립트가 아니라 CSP 에 걸리지 않음 */
function structuredData(page, name, description) {
  const landing = ['/', '/en', '/ja', '/zh'].includes(page.path)
  const site = { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: '오도로그', alternateName: ['OdoLog', 'odolog.dev'] }
  const about = landing
    ? {
        '@type': 'WebApplication',
        name: page.path === '/' ? '오도로그' : 'OdoLog',
        url: SITE + page.path,
        description,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Web',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
      }
    : { '@type': 'WebPage', name, url: SITE + page.path, description, isPartOf: { '@id': site['@id'] } }
  // </script> 로 끝나지 않게
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': [site, about] }).replace(/</g, '\\u003c')
}

const escape = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** 바깥 껍데기에 화면이 정한 제목·설명·링크와 본문을 끼움 */
function assemble(document, page) {
  const title = document.title
  const description = document.querySelector('meta[name="description"]').content
  const url = SITE + page.path
  const links = [...document.querySelectorAll('link[rel="canonical"], link[rel="alternate"][hreflang]')].map((link) => link.outerHTML)
  if (document.querySelector('meta[name="robots"]') !== null) throw new Error(`${page.path} 가 noindex 로 그려짐`)
  if (links.length === 0) throw new Error(`${page.path} 에 정식 주소가 없음`)

  const app = document.getElementById('root')
  // 운영 CSP 가 style 속성을 막음(style-src 'self'). 남기면 콘솔 오류만 남
  app.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'))

  const swaps = [
    [/<html lang="[^"]*"/, `<html lang="${document.documentElement.lang}"`],
    [/<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`],
    [/(<meta name="description" content=")[^"]*/, `$1${escape(description)}`],
    [/(<meta property="og:title" content=")[^"]*/, `$1${escape(title)}`],
    [/(<meta property="og:description" content=")[^"]*/, `$1${escape(description)}`],
    [/(<meta property="og:locale" content=")[^"]*/, `$1${page.locale}`],
    [/<\/head>/, `  <meta property="og:url" content="${url}" />\n    ${links.join('\n    ')}\n    <script type="application/ld+json">${structuredData(page, title, description)}</script>\n  </head>`],
    [/<div id="root"><\/div>/, `<div id="root">${app.innerHTML}</div>`],
  ]
  return swaps.reduce((html, [pattern, value]) => {
    if (!pattern.test(html)) throw new Error(`${page.path}: index.html 에 ${pattern} 자리가 없음`)
    // 본문의 $ 가 자리 표시로 읽히지 않게. $1 은 직접 바꿈
    return html.replace(pattern, (_, group) => value.replace(/^\$1/, () => group ?? ''))
  }, shell)
}

writeFileSync(dist('app.html'), shell.replace('</head>', '  <meta name="robots" content="noindex" />\n  </head>'))
for (const page of PAGES) {
  const html = assemble(await draw(page), page)
  mkdirSync(dirname(dist(page.file)), { recursive: true })
  writeFileSync(dist(page.file), html)
  console.log(`  ${page.path.padEnd(30)} → ${page.file.padEnd(34)} ${(Buffer.byteLength(html) / 1024).toFixed(1)}kB`)
}
process.exit(0)
