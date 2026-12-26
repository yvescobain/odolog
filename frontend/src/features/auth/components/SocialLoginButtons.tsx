import type { ReactNode } from 'react'

import { socialStartUrl } from '@/features/auth/api/social'
import type { SocialProvider } from '@/features/auth/socialProvider'
import { keepSocialReturn } from '@/features/auth/socialReturn'
import type { SocialReturn } from '@/features/auth/socialReturn'
import { useSocialProviders } from '@/features/auth/useSocialProviders'
import { useI18n } from '@/shared/i18n/I18nContext'
import { cn } from '@/shared/ui/cn'

/** 색·기호·12px 모서리는 카카오와 구글이 정한 버튼 모양. 우리 토큰으로 바꾸지 않음 */
const LOOKS: Record<SocialProvider, { className: string; mark: ReactNode }> = {
  kakao: {
    className: 'bg-kakao text-kakao-foreground',
    mark: (
      <svg viewBox="0 0 24 24" className="size-[1.125rem] fill-black" aria-hidden="true">
        <path d="M12 3C6.48 3 2 6.54 2 10.9c0 2.8 1.86 5.27 4.67 6.67l-.96 3.52c-.08.31.27.56.54.38l4.2-2.79c.51.05 1.02.12 1.55.12 5.52 0 10-3.54 10-7.9S17.52 3 12 3z" />
      </svg>
    ),
  },
  google: {
    className: 'border border-google-border bg-google text-google-foreground',
    mark: (
      <svg viewBox="0 0 48 48" className="size-[1.125rem]" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    ),
  },
}

/** '또는' 줄 + 쓸 수 있는 외부 로그인 버튼. 하나도 없으면 아무것도 그리지 않음 */
export function SocialLoginButtons({ kind, returnTo = null }: { kind: 'login' | 'start'; returnTo?: SocialReturn | null }) {
  const { t } = useI18n()
  const providers = useSocialProviders()

  if (providers.length === 0) {
    return null
  }

  return (
    <div className="flex animate-fade flex-col gap-3 pt-5">
      <p className="mb-2 flex items-center gap-3 text-caption text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        {t.social.or}
      </p>
      {providers.map((provider) => (
        <a
          key={provider}
          href={socialStartUrl(provider)}
          onClick={() => keepSocialReturn(returnTo)}
          className={cn(
            'flex h-11 items-center justify-center gap-2 rounded-[12px] px-6 text-[0.875rem] font-medium press outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            LOOKS[provider].className,
          )}
        >
          {LOOKS[provider].mark}
          {t.social[provider][kind]}
        </a>
      ))}
    </div>
  )
}
