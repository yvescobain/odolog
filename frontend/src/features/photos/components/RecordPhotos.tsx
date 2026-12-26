import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ImagePlus, X } from 'lucide-react'

import { Button } from '@/shared/ui/base/button'
import { ErrorText } from '@/shared/ui/state'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { queryKeys } from '@/shared/api/queryKeys'
import { MAX_PHOTOS_PER_RECORD } from '@/shared/lib/limits'
import { deletePhoto, fetchPhotoContent, fetchPhotos, uploadPhoto } from '@/features/photos/api/endpoints'
import type { PhotoTarget } from '@/features/photos/api/types'
import { UnreadablePhotoError, resizePhoto } from '@/features/photos/components/resizePhoto'
import { toDataUrl } from '@/features/photos/components/toDataUrl'

/**
 * 기록 하나의 영수증 사진. 고르면 바로 올리고 지우면 바로 지움(기록 저장과 따로)
 * 폼 안에 있어서 버튼은 전부 type="button"
 */
export function RecordPhotos({
  vehicleId,
  target,
  recordId,
}: {
  vehicleId: string
  target: PhotoTarget
  recordId: string
}) {
  const { t } = useI18n()
  const dialog = useDialog()
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const { data, isError, error: loadError } = useQuery({
    queryKey: queryKeys.photos(vehicleId),
    queryFn: () => fetchPhotos(vehicleId),
  })
  const photos = (data ?? []).filter((photo) => photo.recordId === recordId)
  const full = photos.length >= MAX_PHOTOS_PER_RECORD

  function refresh() {
    return queryClient.invalidateQueries({ queryKey: queryKeys.photos(vehicleId), exact: true })
  }

  async function handleFiles(files: File[]) {
    setError(null)
    const room = MAX_PHOTOS_PER_RECORD - photos.length
    setAdding(true)
    try {
      for (const file of files.slice(0, room)) {
        await uploadPhoto(vehicleId, target, recordId, await resizePhoto(file))
      }
      // 남는 장수는 말없이 버리지 않음
      if (files.length > room) {
        setError(t.errors.codes.PHOTO_LIMIT)
      }
    } catch (caught) {
      setError(caught instanceof UnreadablePhotoError ? t.photos.unreadable : errorMessage(caught, t, t.photos.uploadFailed))
    } finally {
      await refresh()
      setAdding(false)
    }
  }

  async function handleRemove(photoId: string) {
    if (!(await dialog.confirm(t.photos.confirmRemove, { confirmLabel: t.common.delete, destructive: true }))) {
      return
    }
    setError(null)
    setRemoving(photoId)
    try {
      await deletePhoto(vehicleId, photoId)
    } catch (caught) {
      setError(errorMessage(caught, t, t.photos.removeFailed))
    } finally {
      await refresh()
      setRemoving(null)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-caption font-medium text-foreground">{t.photos.title}</p>
        <p className="text-caption text-muted-foreground">{t.photos.hint(MAX_PHOTOS_PER_RECORD)}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {photos.map((photo, index) => (
          <div key={photo.id} className="relative">
            <PhotoThumb vehicleId={vehicleId} photoId={photo.id} label={t.photos.open(index + 1)} />
            <Button
              type="button"
              size="icon-xs"
              variant="secondary"
              className="absolute -top-2 -right-2 rounded-full"
              disabled={removing === photo.id}
              aria-label={`${t.photos.remove} ${index + 1}`}
              onClick={() => void handleRemove(photo.id)}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        ))}

        {!full && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={adding || data === undefined}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus className="size-4" aria-hidden="true" />
            {adding ? t.photos.adding : t.photos.add}
          </Button>
        )}
        {/* 숨긴 파일 칸. 버튼이 대신 엶 */}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            // 같은 파일을 다시 골라도 change 가 오게
            event.target.value = ''
            if (files.length > 0) {
              void handleFiles(files)
            }
          }}
        />
      </div>

      {isError && <ErrorText message={errorMessage(loadError, t, t.photos.loadFailed)} />}
      {error !== null && <ErrorText message={error} />}
    </div>
  )
}

/** 작은 사진. 누르면 새 탭에서 원래 크기로 */
function PhotoThumb({ vehicleId, photoId, label }: { vehicleId: string; photoId: string; label: string }) {
  const { t } = useI18n()
  // 한 번 올린 사진은 바뀌지 않음
  // 작은 그림은 data URL. Blob URL 은 놓아줄 때를 따로 챙겨야 함
  const { data, isError } = useQuery({
    queryKey: queryKeys.photo(vehicleId, photoId),
    queryFn: async () => {
      const blob = await fetchPhotoContent(vehicleId, photoId)
      return { blob, url: await toDataUrl(blob) }
    },
    staleTime: Infinity,
  })

  const box = 'flex size-20 items-center justify-center overflow-hidden rounded-xl border border-border bg-wash'
  if (data === undefined) {
    return (
      <div className={box} role={isError ? 'img' : undefined} aria-label={isError ? t.photos.loadFailed : undefined}>
        {isError && <X className="size-4 text-muted-foreground" aria-hidden="true" />}
      </div>
    )
  }
  return (
    <button type="button" className={box} aria-label={label} onClick={() => openInNewTab(data.blob)}>
      <img src={data.url} alt="" className="size-full object-cover" />
    </button>
  )
}

/** 브라우저가 data: 주소의 새 탭을 막아 Blob URL 로. 새 탭이 읽을 시간을 두고 놓아줌 */
function openInNewTab(blob: Blob) {
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener')
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
