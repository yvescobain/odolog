import { beforeEach, describe, expect, it, vi } from 'vitest'
import source from '../../../public/sw.js?raw'

// 워커(public/sw.js)는 번들 밖의 평범한 스크립트라 가짜 self·caches·fetch 위에서 그대로 돌려 봄
// 시험 파일을 public 에 두면 빌드 결과에 그대로 복사되어 여기에
const ORIGIN = 'https://odolog.app'

type Listener = (event: { request?: Request; respondWith?: (r: Promise<Response>) => void; waitUntil?: (p: Promise<unknown>) => void }) => void

function load() {
  const listeners: Record<string, Listener> = {}
  const store = new Map<string, Response>()
  const cache = {
    match: vi.fn(async (key: Request | string) => store.get(typeof key === 'string' ? key : new URL(key.url).pathname)?.clone()),
    put: vi.fn(async (key: Request | string, response: Response) => {
      store.set(typeof key === 'string' ? key : new URL(key.url).pathname, response)
    }),
    addAll: vi.fn(async () => {}),
  }
  const caches = { open: vi.fn(async () => cache), keys: vi.fn(async () => []), delete: vi.fn() }
  const fetchMock = vi.fn<(request: Request) => Promise<Response>>()
  const self = {
    location: new URL(ORIGIN),
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener
    },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  }
  new Function('self', 'caches', 'fetch', source)(self, caches, fetchMock)

  /** 워커가 끼면 그 응답, 안 끼면 null */
  function request(url: string, init: { method?: string; navigate?: boolean } = {}) {
    let responded: Promise<Response> | null = null
    const req = new Request(url, { method: init.method ?? 'GET' })
    if (init.navigate) Object.defineProperty(req, 'mode', { value: 'navigate' })
    listeners.fetch({ request: req, respondWith: (r) => (responded = r) })
    return responded as Promise<Response> | null
  }

  return { request, fetchMock, store }
}

/** fetch 가 돌려주는 같은 출처 응답 */
function basic(body: string, contentType = 'text/html') {
  const response = new Response(body, { headers: { 'content-type': contentType } })
  Object.defineProperty(response, 'type', { value: 'basic' })
  return response
}

describe('sw.js — 앱 껍데기만 캐시', () => {
  let worker: ReturnType<typeof load>

  beforeEach(() => {
    worker = load()
  })

  it('API 는 같은 출처든 다른 출처든 건드리지 않는다 — 옛 기록·앞 계정의 데이터가 캐시에서 나오면 안 됨', () => {
    expect(worker.request(`${ORIGIN}/api/users/me`)).toBeNull()
    expect(worker.request('https://api.odolog.app/api/vehicles')).toBeNull()
  })

  it('쓰기 요청은 건드리지 않는다', () => {
    expect(worker.request(`${ORIGIN}/assets/index-abc.js`, { method: 'POST' })).toBeNull()
  })

  it('화면 이동은 늘 새 HTML 을 받고 "/" 로 저장한다', async () => {
    worker.fetchMock.mockResolvedValue(basic('<html>new</html>'))

    const response = await worker.request(`${ORIGIN}/vehicles/abc`, { navigate: true })

    expect(await response!.text()).toBe('<html>new</html>')
    expect(worker.store.has('/')).toBe(true)
  })

  it('주소창으로 연 텍스트 파일은 껍데기 자리에 저장하지 않는다', async () => {
    worker.fetchMock.mockResolvedValue(basic('User-agent: *', 'text/plain'))

    await worker.request(`${ORIGIN}/robots.txt`, { navigate: true })

    expect(worker.store.has('/')).toBe(false)
  })

  it('연결이 없으면 저장된 껍데기로 연다', async () => {
    worker.store.set('/', basic('<html>saved</html>'))
    worker.fetchMock.mockRejectedValue(new TypeError('offline'))

    const response = await worker.request(`${ORIGIN}/me`, { navigate: true })

    expect(await response!.text()).toBe('<html>saved</html>')
  })

  it('해시가 붙은 빌드 파일은 캐시에 있으면 받지 않는다', async () => {
    worker.store.set('/assets/index-abc.js', basic('cached'))

    const response = await worker.request(`${ORIGIN}/assets/index-abc.js`)

    expect(await response!.text()).toBe('cached')
    expect(worker.fetchMock).not.toHaveBeenCalled()
  })

  it('목록에 없는 파일은 건드리지 않는다', () => {
    expect(worker.request(`${ORIGIN}/robots.txt`)).toBeNull()
  })
})
