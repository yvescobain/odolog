import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ImagePlus } from 'lucide-react'

import { UnreadablePhotoError, resizePhoto } from '@/features/photos/components/resizePhoto'
import { toDataUrl } from '@/features/photos/components/toDataUrl'
import { deleteVehiclePhoto, fetchVehiclePhoto, uploadVehiclePhoto } from '@/features/vehicles/api/endpoints'
import type { VehicleResponse } from '@/features/vehicles/api/types'
import { queryKeys } from '@/shared/api/queryKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { Button } from '@/shared/ui/base/button'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { ErrorText } from '@/shared/ui/state'

/**
 * 차량 상세 맨 위. 올린 사진이 있으면 사진, 없으면 차 그림(children)
 * 고르면 바로 올리고 지우면 바로 지움. 올리기·지우기는 주인만
 */
export function VehiclePicture({
  vehicle,
  editable,
  onUpdated,
  children,
}: {
  vehicle: VehicleResponse
  editable: boolean
  onUpdated: (vehicle: VehicleResponse) => void
  /** 사진이 없거나 못 받았을 때의 차 그림. 종류를 모르는 차면 null */
  children: ReactNode
}) {
  const { t } = useI18n()
  const dialog = useDialog()
  const inputRef = useRef<HTMLInputElement>(null)
  const [working, setWorking] = useState<'adding' | 'removing' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // 옛 서버의 응답에는 칸이 없음
  const photoId = vehicle.photoId ?? null

  const photo = useQuery({
    queryKey: queryKeys.vehiclePhoto(vehicle.id, photoId ?? ''),
    queryFn: async () => toDataUrl(await fetchVehiclePhoto(vehicle.id, photoId ?? '')),
    enabled: photoId !== null,
    // 한 번 올린 사진은 바뀌지 않음
    staleTime: Infinity,
  })

  async function handleFile(file: File) {
    setError(null)
    setWorking('adding')
    try {
      onUpdated(await uploadVehiclePhoto(vehicle.id, await resizePhoto(file)))
    } catch (caught) {
      setError(caught instanceof UnreadablePhotoError ? t.photos.unreadable : errorMessage(caught, t, t.photos.uploadFailed))
    } finally {
      setWorking(null)
    }
  }

  async function handleRemove() {
    if (!(await dialog.confirm(t.photos.confirmRemove, { confirmLabel: t.common.delete, destructive: true }))) {
      return
    }
    setError(null)
    setWorking('removing')
    try {
      onUpdated(await deleteVehiclePhoto(vehicle.id))
    } catch (caught) {
      setError(errorMessage(caught, t, t.photos.removeFailed))
    } finally {
      setWorking(null)
    }
  }

  // 받는 동안도 사진과 같은 자리. 아래 내용이 밀리지 않게
  const frame = 'mx-auto aspect-[3/2] w-full max-w-lg rounded-xl sm:rounded-2xl'

  return (
    <div className="flex flex-col gap-3">
      {photoId === null || photo.isError ? (
        children
      ) : photo.data === undefined ? (
        <div className={`${frame} bg-wash`} aria-hidden="true" />
      ) : (
        <img
          src={photo.data}
          alt={t.vehicles.photo.alt(`${vehicle.manufacturer} ${vehicle.modelName}`)}
          className={`${frame} animate-fade object-cover`}
        />
      )}

      {photo.isError && <ErrorText message={errorMessage(photo.error, t, t.photos.loadFailed)} />}
      {error !== null && <ErrorText message={error} />}

      {editable && (
        <div className="flex flex-col items-center gap-1">
          <div className="flex flex-wrap items-center justify-center gap-1">
            <Button size="sm" variant="ghost" disabled={working !== null} onClick={() => inputRef.current?.click()}>
              <ImagePlus className="size-4" aria-hidden="true" />
              {working === 'adding' ? t.photos.adding : photoId === null ? t.vehicles.photo.add : t.vehicles.photo.change}
            </Button>
            {photoId !== null && (
              <Button size="sm" variant="ghost" disabled={working !== null} onClick={() => void handleRemove()}>
                {working === 'removing' ? t.common.deleting : t.photos.remove}
              </Button>
            )}
          </div>
          {/* 올리기 전에만. 번호판이 보이는 사진이 흔함 */}
          {photoId === null && (
            <p className="max-w-sm text-center text-caption text-balance text-muted-foreground">{t.vehicles.photo.note}</p>
          )}
          {/* 숨긴 파일 칸. 버튼이 대신 엶 */}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="vehicle-photo-input"
            onChange={(event) => {
              const file = event.target.files?.[0]
              // 같은 파일을 다시 골라도 change 가 오게
              event.target.value = ''
              if (file !== undefined) void handleFile(file)
            }}
          />
        </div>
      )}
    </div>
  )
}
