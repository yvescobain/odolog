import { ChevronLeft } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'

import { paintVar, paintsToShow } from '@/shared/lib/paint'
import { PaintGlow } from '@/shared/ui/paint-glow'

/**
 * 앱 화면 한 장의 껍데기. 머리말과 간격 담당
 *
 * eyebrow  소속. 로그인·회원가입은 없음
 * back     목록에서 들어온 화면만
 * action   이 화면에서 새로 만드는 동작 하나
 * glow     위쪽에 번질 차 색 이름들(차량 상세는 하나, 홈은 셋까지)
 */
export function Page({
  back,
  eyebrow,
  title,
  description,
  action,
  glow,
  children,
}: {
  back?: { to: string; label: string }
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
  glow?: (string | null)[]
  children?: ReactNode
}) {
  // 카드·유리 버튼의 윗변이 받는 빛(shadow-glass)에 주광이 조금 섞임. 색이 아니라 같은 광원 아래 있다는 표시
  const key = paintsToShow(glow ?? [])[0]
  const rim =
    key === undefined
      ? undefined
      : ({ '--rim': `color-mix(in oklab, var(--glass-highlight), ${paintVar(key, 'glint')} 24%)` } as CSSProperties)

  return (
    <div className="flex flex-col gap-10 sm:gap-14" style={rim}>
      {glow !== undefined && <PaintGlow colors={glow} />}
      {/* data-page-head: 바로 뒤 Section 이 자기 괘선을 빼는 표시 */}
      <div data-page-head className="flex flex-col gap-6">
        {back !== undefined && (
          <Link
            to={back.to}
            className="-ml-1 inline-flex w-fit items-center gap-1 text-caption text-muted-foreground transition-opacity duration-200 ease-apple hover:opacity-70"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
            {back.label}
          </Link>
        )}

        <header className="flex flex-col gap-5 sm:gap-7">
          {/* 제목과 버튼이 한 줄에 안 들어가면 버튼이 아래로. 안 접으면 좁은 화면에서 제목이 글자 단위로 눌림 */}
          <div className="flex flex-wrap items-end justify-between gap-4 sm:gap-8">
            <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
              {eyebrow !== undefined && (
                <p className="text-eyebrow text-muted-foreground uppercase">{eyebrow}</p>
              )}

              {/* text-balance: 둘째 줄 외톨이 단어 방지 */}
              <h1 className="text-title text-balance text-strong">{title}</h1>
            </div>

            {action !== undefined && <div className="shrink-0 pb-2">{action}</div>}
          </div>

          {/* 설명 폭 46ch */}
          {description !== undefined && (
            <p className="max-w-[46ch] text-lede text-muted-foreground">{description}</p>
          )}
        </header>

        {/* 머리말 아래 기준선. 화면당 하나뿐인 등장 연출 */}
        <hr className="rule-draw border-t border-border" />
      </div>

      {children}
    </div>
  )
}

/** 폼 맨 아래 버튼 줄. 주 동작 먼저, 취소는 ghost */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="mt-4 flex gap-2">{children}</div>
}
