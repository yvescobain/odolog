import { Moon, Sun } from 'lucide-react'

import { useI18n } from '@/shared/i18n/I18nContext'
import { useTheme } from '@/shared/theme/ThemeContext'
import { cn } from '@/shared/ui/cn'

/**
 * 좁은 화면 헤더용 버튼 하나. 지금 보이는 모드의 반대로 전환
 * 세 칸 토글(92px)은 폰 헤더에 안 들어감. 시스템 설정 따름은 프로필의 화면 구역에서
 */
export function ThemeQuickToggle({ className }: { className?: string }) {
  const { resolved, setTheme } = useTheme()
  const { t } = useI18n()

  const next = resolved === 'dark' ? 'light' : 'dark'
  const label = next === 'dark' ? t.theme.switchToDark : t.theme.switchToLight
  // 바뀔 모드의 아이콘. 다크로 가는 버튼은 달
  const Icon = next === 'dark' ? Moon : Sun

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => setTheme(next, event.currentTarget)}
      className={cn(
        // 36px 원. 손가락 누름 영역과 헤더 폭 사이의 타협
        'press grid size-9 place-items-center rounded-lg border border-border bg-control text-muted-foreground outline-none hover:bg-control-hover hover:text-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        className,
      )}
    >
      <Icon className="size-4" strokeWidth={2} />
    </button>
  )
}
