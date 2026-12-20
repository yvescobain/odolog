import { useCallback, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertDialog } from '@base-ui/react/alert-dialog'

import { Button } from '@/shared/ui/base/button'
import { useI18n } from '@/shared/i18n/I18nContext'
import { DialogContext } from '@/shared/ui/dialog/dialog-context'
import type { ConfirmOptions, DialogValue } from '@/shared/ui/dialog/dialog-context'

interface Request extends ConfirmOptions {
  kind: 'confirm' | 'alert'
  message: string
}

/** 확인·알림 창 하나를 앱 전체가 같이 씀. 한 번에 하나, 새로 열면 앞의 것은 취소로 끝남 */
export function DialogProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  // 닫히는 연출 동안에도 글자가 남게 open 과 따로 둠
  const [request, setRequest] = useState<Request | null>(null)
  const [open, setOpen] = useState(false)
  // 렌더와 무관한 응답 통로. state 갱신 함수 안에서 resolve 하면 StrictMode 가 두 번 부름
  const resolveRef = useRef<((ok: boolean) => void) | null>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  const ask = useCallback(
    (next: Request) =>
      new Promise<boolean>((resolve) => {
        resolveRef.current?.(false)
        resolveRef.current = resolve
        setRequest(next)
        setOpen(true)
      }),
    [],
  )

  const finish = useCallback((ok: boolean) => {
    resolveRef.current?.(ok)
    resolveRef.current = null
    setOpen(false)
  }, [])

  const value = useMemo<DialogValue>(
    () => ({
      confirm: (message, options = {}) => ask({ kind: 'confirm', message, ...options }),
      alert: async (message) => {
        await ask({ kind: 'alert', message })
      },
    }),
    [ask],
  )

  const destructive = request?.destructive === true

  return (
    <DialogContext value={value}>
      {children}

      <AlertDialog.Root
        open={open}
        // Esc 는 취소. 알림 창은 확인과 같은 뜻
        onOpenChange={(next) => {
          if (!next) finish(false)
        }}
        onOpenChangeComplete={(next) => {
          if (!next) setRequest(null)
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className="fixed inset-0 z-[70] bg-black/35 transition-opacity duration-200 ease-apple data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
          <AlertDialog.Popup
            // 바닥은 불투명(bg-background). 카드 면(bg-card)은 반투명이라 뒤 글자가 비쳐 문구와 겹침
            // 지울 때는 취소에 먼저. Enter 한 번에 지워지지 않게
            initialFocus={destructive ? cancelRef : confirmRef}
            className="fixed top-1/2 left-1/2 z-[70] flex w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-6 rounded-3xl border border-border bg-background p-6 text-card-foreground shadow-glass outline-none transition-[opacity,scale] duration-200 ease-apple data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 sm:p-7"
          >
            {/* 낭독기용 이름. 보이는 글은 아래 설명 하나 */}
            <AlertDialog.Title className="sr-only">
              {request?.kind === 'alert' ? t.dialog.notice : t.dialog.title}
            </AlertDialog.Title>
            {/* 사전 문구의 \n 줄바꿈을 그대로 */}
            <AlertDialog.Description className="text-body leading-relaxed whitespace-pre-line text-strong">
              {request?.message}
            </AlertDialog.Description>

            <div className="flex flex-wrap justify-end gap-2">
              {request?.kind === 'confirm' && (
                <Button ref={cancelRef} variant="secondary" onClick={() => finish(false)}>
                  {t.common.cancel}
                </Button>
              )}
              <Button
                ref={confirmRef}
                variant={destructive ? 'destructive' : 'default'}
                // 창 바탕이 카드보다 어두워 3%까지. 더 진하면 빨강 글자가 AA(4.5) 밑
                className={destructive ? 'bg-destructive/3 hover:bg-destructive/3' : undefined}
                onClick={() => finish(true)}
              >
                {request?.confirmLabel ?? t.dialog.ok}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </DialogContext>
  )
}
