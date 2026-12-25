import { useQuery } from '@tanstack/react-query'

import { fetchKakaoStatus, KAKAO_START_URL } from '@/features/auth/api/kakao'
import { keepKakaoReturn } from '@/features/auth/kakaoReturn'
import type { KakaoReturn } from '@/features/auth/kakaoReturn'
import { useI18n } from '@/shared/i18n/I18nContext'
import { queryKeys } from '@/shared/api/queryKeys'

/** '또는' 줄 + 카카오 버튼. 서버에 키가 없거나 묻지 못하면 아무것도 그리지 않음 */
export function KakaoLoginButton({ label, returnTo = null }: { label: string; returnTo?: KakaoReturn | null }) {
  const { t } = useI18n()
  const { data } = useQuery({ queryKey: queryKeys.kakaoStatus(), queryFn: fetchKakaoStatus, staleTime: Infinity })

  if (data?.enabled !== true) {
    return null
  }

  return (
    <div className="flex animate-fade flex-col gap-5 pt-5">
      <p className="flex items-center gap-3 text-caption text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        {t.kakao.or}
      </p>
      {/* 색·말풍선·12px 모서리는 카카오가 정한 버튼 모양 */}
      <a
        href={KAKAO_START_URL}
        onClick={() => keepKakaoReturn(returnTo)}
        className="flex h-11 items-center justify-center gap-2 rounded-[12px] bg-kakao px-6 text-[0.875rem] font-medium text-kakao-foreground press outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <svg viewBox="0 0 24 24" className="size-[1.125rem] fill-black" aria-hidden="true">
          <path d="M12 3C6.48 3 2 6.54 2 10.9c0 2.8 1.86 5.27 4.67 6.67l-.96 3.52c-.08.31.27.56.54.38l4.2-2.79c.51.05 1.02.12 1.55.12 5.52 0 10-3.54 10-7.9S17.52 3 12 3z" />
        </svg>
        {label}
      </a>
    </div>
  )
}
