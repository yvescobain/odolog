import { api, apiUrl } from '@/shared/api/client'
import type { KakaoSignUpRequest, UserResponse } from '@/features/auth/api/types'

/** 서버에 카카오 키가 있는지. 없으면 버튼을 그리지 않음 */
export function fetchKakaoStatus() {
  return api.get<{ enabled: boolean }>('/api/auth/kakao')
}

/** 닉네임을 정하고 가입. 이메일은 서버가 카카오에서 받아 세션에 둔 것. 401 이면 그 확인이 만료됨 */
export function signUpWithKakao(request: KakaoSignUpRequest) {
  return api.post<UserResponse>('/api/auth/kakao/signup', request)
}

/** 내 계정에 카카오가 연결돼 있는지 */
export function fetchKakaoLink() {
  return api.get<{ linked: boolean }>('/api/auth/kakao/link')
}

/** 현재 비밀번호를 확인하고 카카오 주소를 받음. 결과는 /me?kakao= 로 돌아옴 */
export function startKakaoLink(currentPassword: string) {
  return api.post<{ authorizeUrl: string }>('/api/auth/kakao/link', { currentPassword })
}

/** 204. 이 화면 말고 다른 기기의 로그인도 함께 끊김 */
export function unlinkKakao(currentPassword: string) {
  return api.del('/api/auth/kakao/link', { currentPassword })
}

/** 사이트를 떠남. 시험이 가로채는 자리 */
export function leaveTo(url: string) {
  window.location.assign(url)
}

/** fetch 가 아니라 브라우저가 직접 여는 주소. 카카오를 다녀와 우리 화면으로 돌아옴 */
export const KAKAO_START_URL = apiUrl('/api/auth/kakao/start')
