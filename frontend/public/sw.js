// 앱 껍데기(HTML·JS·CSS·아이콘)만 캐시. API 는 건드리지 않음 — 옛 기록·남의 계정 데이터가 캐시에서 보이면 안 됨
// 캐시 이름의 빌드 표시는 vite.config.ts 가 빌드마다 바꿈. 바뀐 워커가 깔리면 옛 캐시를 지움
const CACHE = 'odolog-shell-__ODOLOG_BUILD__'
// 껍데기는 app.html. '/' 는 소개 화면이 그려져 있어 연결 없이 열면 회원에게 소개가 보임
const SHELL = ['/app.html', '/favicon.svg', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const strategy = strategyFor(event.request)
  if (strategy === 'network-first') event.respondWith(networkFirst(event.request))
  if (strategy === 'cache-first') event.respondWith(cacheFirst(event.request))
})

/** 요청마다 처리 방식. null 이면 워커가 끼지 않음(브라우저 기본) */
function strategyFor(request) {
  if (request.method !== 'GET') return null
  const url = new URL(request.url)
  // API 가 다른 출처면 여기서, 같은 출처(프록시)면 경로로 거름
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return null
  // 화면 이동은 늘 새 HTML 부터. 연결이 없을 때만 저장된 껍데기
  if (request.mode === 'navigate') return 'network-first'
  // 빌드 파일은 이름에 내용 해시가 있어 바뀌지 않음
  if (url.pathname.startsWith('/assets/') || SHELL.includes(url.pathname)) return 'cache-first'
  return null
}

/** 화면 이동. 껍데기는 워커를 깔 때 받은 것만 씀. 화면마다 HTML 이 달라 여기서 덮어쓰지 않음 */
async function networkFirst(request) {
  try {
    return await fetch(request)
  } catch (error) {
    const cached = await (await caches.open(CACHE)).match('/app.html')
    if (cached) return cached
    throw error
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok && response.type === 'basic') await cache.put(request, response.clone())
  return response
}
