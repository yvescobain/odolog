import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/shared/ui/cn"

import { controlClassName } from "@/shared/ui/form/control"
import { useHintId } from "@/shared/ui/form/field-context"

// 숫자 칸의 폰 키보드. 안 정하면 아이폰은 기호가 섞인 키보드를 띄움. 소수를 받는 칸만 점이 있는 것
function keypadFor(type: string | undefined, step: string | number | undefined) {
  if (type !== "number") return undefined
  return step === undefined || Number.isInteger(Number(step)) ? "numeric" : "decimal"
}

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  const hintId = useHintId(props.id)

  return (
    <InputPrimitive
      type={type}
      inputMode={keypadFor(type, props.step)}
      data-slot="input"
      aria-describedby={hintId}
      className={cn(
        controlClassName,
        "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-strong",
        className
      )}
      {...props}
    />
  )
}

export { Input }
