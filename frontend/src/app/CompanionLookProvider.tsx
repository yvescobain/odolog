import { useMemo } from 'react'
import type { ReactNode } from 'react'

import { useAuth } from '@/features/auth/context/AuthContext'
import { CompanionLookContext, companionLook } from '@/shared/ui/companion-look'

/** 계정에 저장된 캐릭터를 화면 전체에. 사용자를 알아야 해서 app 층 */
export function CompanionLookProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const look = useMemo(
    () => companionLook(user?.companionShape, user?.companionColor),
    [user?.companionShape, user?.companionColor],
  )
  return <CompanionLookContext value={look}>{children}</CompanionLookContext>
}
