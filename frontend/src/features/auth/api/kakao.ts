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

/** fetch 가 아니라 브라우저가 직접 여는 주소. 카카오를 다녀와 우리 화면으로 돌아옴 */
export const KAKAO_START_URL = apiUrl('/api/auth/kakao/start')
