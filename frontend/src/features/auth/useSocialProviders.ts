import { useQueries } from '@tanstack/react-query'

import { fetchSocialStatus } from '@/features/auth/api/social'
import { socialOrder } from '@/features/auth/socialProvider'
import { queryKeys } from '@/shared/api/queryKeys'
import { useI18n } from '@/shared/i18n/I18nContext'

/** 지금 쓸 수 있는 외부 로그인. 언어에 맞춘 순서. 둘 다 답을 받기 전에는 빈 목록(버튼이 차례로 끼어들지 않게) */
export function useSocialProviders() {
  const { language } = useI18n()
  const providers = socialOrder(language)
  const statuses = useQueries({
    queries: providers.map((provider) => ({
      queryKey: queryKeys.socialStatus(provider),
      queryFn: () => fetchSocialStatus(provider),
      staleTime: Infinity,
    })),
  })
  if (statuses.some((status) => status.isPending)) return []
  return providers.filter((_, index) => statuses[index].data?.enabled === true)
}
