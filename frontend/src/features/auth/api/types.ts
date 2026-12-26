/** 백엔드 user DTO 대응(/v3/api-docs). 백엔드 변경 시 함께 수정 */

import type { Language, Preferences, UnitSystem } from '@/shared/lib/preferences'

/** 가입 확인 링크 요청. 가입 여부와 무관하게 같은 응답. 언어는 메일의 언어 */
export interface SignUpVerificationRequest {
  email: string
  language?: Language
}

/** 가입 완료. 주소는 링크의 토큰이 정함. 설정 넷은 선택, 화면이 브라우저 값으로 채움 */
export interface SignUpRequest extends Preferences {
  token: string
  password: string
  nickname: string
  /** 소개 화면에서 꾸며 본 캐릭터. 안 만졌으면 없음 */
  companionShape?: string
  companionColor?: string
}

/** 카카오로 처음 온 사람의 가입. 이메일은 서버가 카카오에서 받은 것 */
export type SocialSignUpRequest = Omit<SignUpRequest, 'token' | 'password'>

export interface LoginRequest {
  email: string
  password: string
}

/** 본인 재확인용 비밀번호 */
export interface WithdrawRequest {
  password: string
}

export interface UserResponse {
  email: string
  nickname: string
  language: Language
  timeZone: string
  currency: string
  unitSystem: UnitSystem
  /** 주 1회 정비 알림 메일 */
  reminderEmail: boolean
  /** 캐릭터 모양(NONE 은 숨김)·색. 모르는 값은 기본으로(companionLook) */
  companionShape?: string
  companionColor?: string
  /** false 면 카카오로만 가입해 비밀번호가 없음. 옛 백엔드는 안 보냄(있는 것으로) */
  passwordSet?: boolean
}

/** 재설정 링크 요청. 가입 여부와 무관하게 같은 응답 */
export interface PasswordResetRequest {
  email: string
}

export interface PasswordResetConfirmRequest {
  token: string
  newPassword: string
}

export interface EmailChangeConfirmRequest {
  token: string
}
