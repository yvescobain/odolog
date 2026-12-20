import { afterEach, describe, expect, it, vi } from 'vitest'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1'
const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'

// 모듈 안에 제안을 들고 있어 시험마다 새로 읽음
async function fresh() {
  vi.resetModules()
  return import('@/shared/lib/install')
}

function promptEvent() {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: string }>
  }
  event.prompt = vi.fn(async () => {})
  event.userChoice = Promise.resolve({ outcome: 'accepted' })
  return event
}

describe('install — 홈 화면 설치 상태', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('iOS 사파리면 공유 메뉴 안내. 아이패드는 맥으로 자칭해도 터치로 가른다', async () => {
    const { installState } = await fresh()

    expect(installState(IPHONE, 5)).toBe('ios')
    expect(installState(IPAD, 5)).toBe('ios')
    expect(installState(IPAD, 0)).toBe('unavailable')
    // iOS 크롬은 메뉴 위치가 달라 안내하지 않음
    expect(installState(CHROME_IOS, 5)).toBe('unavailable')
    expect(installState(DESKTOP, 0)).toBe('unavailable')
  })

  it('브라우저가 제안을 주면 기본 띠를 막고 버튼으로, 설치를 받아들이면 설치됨', async () => {
    const { installState, promptInstall, startInstallSupport } = await fresh()
    startInstallSupport(false)
    const event = promptEvent()

    window.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
    expect(installState(DESKTOP, 0)).toBe('prompt')
    await promptInstall()
    expect(event.prompt).toHaveBeenCalled()
    expect(installState(DESKTOP, 0)).toBe('installed')
  })

  it('이미 홈 화면 앱으로 열렸으면 설치됨', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(display-mode: standalone)' }))
    const { installState } = await fresh()

    expect(installState(IPHONE, 5)).toBe('installed')
  })

  it('설치를 거절하면 제안은 쓰였고 설치됨도 아니다 — 같은 제안을 두 번 못 띄운다', async () => {
    const { installState, promptInstall, startInstallSupport } = await fresh()
    startInstallSupport(false)
    const event = promptEvent()
    event.userChoice = Promise.resolve({ outcome: 'dismissed' })
    window.dispatchEvent(event)

    await promptInstall()
    expect(installState(DESKTOP, 0)).toBe('unavailable')
    await promptInstall()
    expect(event.prompt).toHaveBeenCalledTimes(1)
  })

  it('다른 길(브라우저 메뉴)로 설치가 끝나면 설치됨으로 바뀌고 구독자에게 알린다', async () => {
    const { installState, startInstallSupport, subscribeInstall } = await fresh()
    startInstallSupport(false)
    const listener = vi.fn()
    const unsubscribe = subscribeInstall(listener)

    window.dispatchEvent(promptEvent())
    expect(listener).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event('appinstalled'))
    expect(listener).toHaveBeenCalledTimes(2)
    expect(installState(DESKTOP, 0)).toBe('installed')

    unsubscribe()
    window.dispatchEvent(new Event('appinstalled'))
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('서비스 워커는 빌드에서만, 페이지를 다 읽은 뒤 등록하고 실패해도 조용하다', async () => {
    const register = vi.fn(async () => {
      throw new Error('등록 실패')
    })
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { register } })

    const first = await fresh()
    first.startInstallSupport(false)
    window.dispatchEvent(new Event('load'))
    expect(register).not.toHaveBeenCalled()

    const second = await fresh()
    second.startInstallSupport(true)
    expect(register).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('load'))
    expect(register).toHaveBeenCalledWith('/sw.js')
  })
})
