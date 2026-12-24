import { useId, useState } from 'react'

import { WheelPanel } from '@/shared/ui/form/wheel-panel'
import { WheelPicker } from '@/shared/ui/form/wheel-picker'
import type { WheelOption } from '@/shared/ui/form/wheel-picker'
import { WheelTrigger } from '@/shared/ui/form/wheel-trigger'

/** 몇 가지 중 하나를 날짜와 같은 휠로 고르는 칸. 터치·데스크톱 같은 모양 */
export function WheelSelect<T extends string>({
  id,
  value,
  options,
  ariaLabel,
  onChange,
}: {
  id: string
  value: T
  options: WheelOption<T>[]
  /** 휠의 이름. 버튼의 이름은 Field 의 label */
  ariaLabel: string
  onChange: (value: T) => void
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()

  return (
    <div className="flex flex-col">
      <WheelTrigger
        id={id}
        text={options.find((option) => option.value === value)?.label ?? value}
        open={open}
        controls={panelId}
        onToggle={() => setOpen(!open)}
      />
      {open && (
        <WheelPanel id={panelId}>
          <WheelPicker options={options} value={value} ariaLabel={ariaLabel} onChange={onChange} />
        </WheelPanel>
      )}
    </div>
  )
}
