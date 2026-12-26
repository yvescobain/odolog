import type { Language } from '@/shared/lib/preferences'

/** 외부 로그인(서버 SocialProvider 의 path). 주소와 문구의 열쇠 */
export const SOCIAL_PROVIDERS = ['kakao', 'google'] as const
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number]

/** 버튼 순서. 한국어는 카카오, 카카오를 안 쓰는 나머지는 구글이 위 */
export function socialOrder(language: Language): readonly SocialProvider[] {
  return language === 'KO' ? SOCIAL_PROVIDERS : ['google', 'kakao']
}

/** 주소에서 온 이름. 모르거나 없으면(옛 서버) 카카오 */
export function toSocialProvider(value: string | null): SocialProvider {
  return SOCIAL_PROVIDERS.find((provider) => provider === value) ?? 'kakao'
}
