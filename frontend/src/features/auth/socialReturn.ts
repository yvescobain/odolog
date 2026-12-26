/**
 * 외부 로그인에 다녀오는 동안 기억할 돌아갈 자리. 사이트를 떠났다 와서 history.state 가 사라짐
 * 이 탭에서만. owner 는 그 주소를 보던 계정(다른 계정으로 들어오면 쓰지 않음)
 */
export interface SocialReturn {
  from: string
  owner?: string
}

const KEY = 'odolog-social-return'

export function keepSocialReturn(target: SocialReturn | null) {
  try {
    if (target === null) {
      sessionStorage.removeItem(KEY)
    } else {
      sessionStorage.setItem(KEY, JSON.stringify(target))
    }
  } catch {
    // 저장 못 하면 차량 목록으로
  }
}

export function readSocialReturn(): SocialReturn | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as SocialReturn | null
    // 우리 화면의 주소만
    return typeof stored?.from === 'string' && /^\/(?!\/)/.test(stored.from) ? stored : null
  } catch {
    return null
  }
}
