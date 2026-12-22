import { Button } from '@/shared/ui/base/button'
import { useI18n } from '@/shared/i18n/I18nContext'

/** 접은 목록을 펼치고 다시 접는 버튼. 목록 바로 아래 */
export function FoldButton({ folded, total, onToggle }: { folded: boolean; total: number; onToggle: () => void }) {
  const { t, f } = useI18n()

  return (
    <Button
      variant="secondary"
      size="sm"
      className="self-center"
      aria-expanded={!folded}
      onClick={(event) => {
        const button = event.currentTarget
        onToggle()
        // 접으면 위가 짧아져 엉뚱한 자리가 보임. 누른 버튼이 보이는 자리로
        if (!folded) requestAnimationFrame(() => button.scrollIntoView?.({ block: 'center' }))
      }}
    >
      {folded ? t.common.showAll(f.count(total)) : t.common.showLess}
    </Button>
  )
}
