import { cn } from '@/shared/ui/cn'
import { controlClassName } from '@/shared/ui/form/control'
import { useHintId } from '@/shared/ui/form/field-context'
import { useI18n } from '@/shared/i18n/I18nContext'

/** 휠을 여닫는 입력창 모양의 버튼. Field 의 htmlFor 연결 유지 */
export function WheelTrigger({
  id,
  text,
  open,
  controls,
  ariaLabel,
  onToggle,
}: {
  id: string
  /** 지금 값의 글자 */
  text: string
  open: boolean
  /** 펼친 휠 상자의 id */
  controls: string
  /** label 로 이름을 줄 수 없는 자리 전용 */
  ariaLabel?: string
  onToggle: () => void
}) {
  const { t } = useI18n()
  const hintId = useHintId(id)

  return (
    <button
      id={id}
      type="button"
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      aria-label={ariaLabel === undefined ? undefined : `${ariaLabel}, ${text}`}
      // label 로 이름을 받으면 그 이름이 버튼 글자를 가림. 값과 도움말은 설명으로 읽힘
      aria-describedby={[`${id}-value`, hintId].filter(Boolean).join(' ')}
      className={cn(controlClassName, 'flex items-center justify-between text-left')}
      onClick={onToggle}
    >
      <span id={`${id}-value`} className="tabular-nums">
        {text}
      </span>
      <span className="text-caption text-muted-foreground">{open ? t.dateWheel.done : t.dateWheel.change}</span>
    </button>
  )
}
