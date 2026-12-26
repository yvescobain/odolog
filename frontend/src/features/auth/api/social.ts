import { api, apiUrl } from '@/shared/api/client'
import type { SocialSignUpRequest, UserResponse } from '@/features/auth/api/types'
import type { SocialProvider } from '@/features/auth/socialProvider'

const base = (provider: SocialProvider) => `/api/auth/${provider}`

/** 서버에 그 로그인의 키가 있는지. 없으면 버튼을 그리지 않음 */
export function fetchSocialStatus(provider: SocialProvider) {
  return api.get<{ enabled: boolean }>(base(provider))
}

/** 닉네임을 정하고 가입. 이메일은 서버가 그쪽에서 받아 세션에 둔 것. 401 이면 그 확인이 만료됨 */
export function signUpWithSocial(provider: SocialProvider, request: SocialSignUpRequest) {
  return api.post<UserResponse>(`${base(provider)}/signup`, request)
}

/** 내 계정에 연결돼 있는지 */
export function fetchSocialLink(provider: SocialProvider) {
  return api.get<{ linked: boolean }>(`${base(provider)}/link`)
}

/** 현재 비밀번호를 확인하고 그쪽 주소를 받음. 결과는 /me?{provider}= 로 돌아옴 */
export function startSocialLink(provider: SocialProvider, currentPassword: string) {
  return api.post<{ authorizeUrl: string }>(`${base(provider)}/link`, { currentPassword })
}

/** 204. 이 화면 말고 다른 기기의 로그인도 함께 끊김 */
export function unlinkSocial(provider: SocialProvider, currentPassword: string) {
  return api.del(`${base(provider)}/link`, { currentPassword })
}

/** 사이트를 떠남. 시험이 가로채는 자리 */
export function leaveTo(url: string) {
  window.location.assign(url)
}

/** fetch 가 아니라 브라우저가 직접 여는 주소. 그쪽을 다녀와 우리 화면으로 돌아옴 */
export function socialStartUrl(provider: SocialProvider) {
  return apiUrl(`${base(provider)}/start`)
}
