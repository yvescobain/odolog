import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/shared/ui/cn"

// 캡슐(rounded-full). 아이콘 크기는 원
// 누름은 press 유틸리티(줄었다 탄성으로 복귀)
const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-transparent bg-clip-padding text-[0.875rem] font-medium tracking-[-0.01em] whitespace-nowrap press outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // 유일한 Accent. 한 화면에 하나만. 유리 아님(글자 대비 고정), 위 테두리 빛만
        default: "bg-primary text-primary-foreground shadow-glass hover:opacity-90",
        // 유리 버튼. 반투명 면 + 흐림 + 위 테두리 빛
        secondary:
          "glass border-border bg-glass-control text-strong shadow-glass hover:bg-glass-control-hover",
        outline:
          "glass border-border-strong bg-glass-control text-foreground shadow-glass hover:bg-glass-control-hover hover:text-strong",
        ghost: "text-muted-foreground hover:bg-wash hover:text-strong",
        // 바탕은 6%까지. 10%면 라이트에서 빨강 글자가 AA(4.5) 밑
        destructive: "text-destructive hover:bg-destructive/6",
        link: "px-0 text-strong underline-offset-4 hover:underline",
      },
      // 결과가 cn 을 거쳐 size 의 글자 크기가 base 의 14px 을 대체
      size: {
        default: "h-11 px-6",
        xs: "h-7 px-3 text-xs",
        sm: "h-8 px-3.5 text-caption",
        lg: "h-13 px-8 text-body",
        icon: "size-10",
        "icon-xs": "size-7",
        "icon-sm": "size-8",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  nativeButton,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      // render 로 링크(<a>)를 그리면 네이티브 버튼이 아님. 안 알려 주면 콘솔 오류 + 버튼 의미가 링크에 덧씌워짐
      nativeButton={nativeButton ?? props.render === undefined}
      {...props}
    />
  )
}

// buttonVariants 미공개. 핫 리로드 유지
export { Button }
