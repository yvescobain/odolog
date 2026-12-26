import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CalendarClock, Fuel, PlugZap, Plus, Receipt, Sparkles, Wrench } from 'lucide-react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { MaintenanceSection } from '@/features/maintenance/components/MaintenanceSection'
import type { MaintenanceListHandle } from '@/features/maintenance/components/MaintenanceSection'
import { ALL_MAINTENANCE } from '@/features/maintenance/components/maintenanceView'
import type { MaintenanceView } from '@/features/maintenance/components/maintenanceView'
import { DistanceRoad } from '@/features/maintenance/components/DistanceRoad'
import { NextServiceCard } from '@/features/maintenance/components/NextServiceCard'
import { CarStage } from '@/features/vehicles/components/CarStage'
import { VehiclePicture } from '@/features/vehicles/components/VehiclePicture'
import { VehicleInfoForm } from '@/features/vehicles/components/VehicleInfoForm'
import { GettingStartedCard } from '@/features/vehicles/components/GettingStartedCard'
import { OdometerHero } from '@/features/vehicles/components/OdometerHero'
import { OdometerForm } from '@/features/vehicles/components/OdometerForm'
import type { OdometerConflict } from '@/features/vehicles/components/OdometerForm'
import { FuelSection } from '@/features/fuel/components/FuelSection'
import { ExpenseSection } from '@/features/expenses/components/ExpenseSection'
import { RenewalCard } from '@/features/renewals/components/RenewalCard'
import { FuelSummaryCard } from '@/features/fuel/components/FuelSummaryCard'
import { AnnualReportCard } from '@/features/reports/components/AnnualReportCard'
import { ShareCard } from '@/features/shares/components/ShareCard'
import { MemberNotice } from '@/features/shares/components/MemberNotice'
import { Button } from '@/shared/ui/base/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/base/card'
import { Page } from '@/shared/ui/layout/page'
import { ErrorText, Skeleton } from '@/shared/ui/state'
import { ApiError } from '@/shared/api/client'
import { invalidateAfterMaintenance, queryKeys } from '@/shared/api/queryKeys'
import { useI18n } from '@/shared/i18n/I18nContext'
import { useDialog } from '@/shared/ui/dialog/dialog-context'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { deleteVehicle, fetchVehicle } from '@/features/vehicles/api/endpoints'
import { bodyTypeOf } from '@/features/vehicles/bodyType'
import { readNewMaintenance } from '@/shared/lib/newMaintenance'
import { paintOf } from '@/shared/lib/paint'
import type { VehicleResponse } from '@/features/vehicles/api/types'
import type { RecordListHandle } from '@/shared/lib/hooks/useRecordList'
import { useMediaQuery } from '@/shared/lib/hooks/useMediaQuery'

export function VehicleDetailPage() {
  // URL 파라미터는 문자열
  const { vehicleId } = useParams<{ vehicleId: string }>()
  const navigate = useNavigate()
  const { t } = useI18n()
  const dialog = useDialog()
  const queryClient = useQueryClient()

  // 공개 id 문자열 그대로
  const id = vehicleId ?? ''

  // 남의 차량·없는 차량 모두 404
  const { data: vehicle, isPending, error } = useQuery({
    queryKey: queryKeys.vehicleDetail(id),
    queryFn: () => fetchVehicle(id),
  })

  // 주행거리 409 문구와 그때의 값. 폼은 주행거리 key 로 재생성되므로 재조회 뒤에도 남게 여기 보관
  const [odometerConflict, setOdometerConflict] = useState<OdometerConflict | null>(null)
  // 정비 이력 목록의 페이지·필터. 빠른 정비가 저장되면 첫 장·전체로
  const [maintenanceView, setMaintenanceView] = useState<MaintenanceView>(ALL_MAINTENANCE)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const maintenanceRef = useRef<MaintenanceListHandle>(null)
  const fuelRef = useRef<RecordListHandle>(null)
  const expenseRef = useRef<RecordListHandle>(null)
  // 두 열(lg, 64rem)인지. 차량 정보·공유 카드의 자리를 가름
  const twoColumns = useMediaQuery('(min-width: 64rem)')

  // 홈의 캐릭터가 꺼낸 정비를 누르고 옴. 차량을 받아 카드가 그려진 뒤 그 종류로 폼을 엶
  const { state } = useLocation()
  const [requested] = useState(() => readNewMaintenance(state))
  const openedRef = useRef(false)
  const loaded = vehicle !== undefined
  useEffect(() => {
    if (!loaded || requested === null || openedRef.current) return
    openedRef.current = true
    // 새로 고침·뒤로 가기에 다시 열리지 않게 기록에서 지움. navigate 로 바꾸면 화면이 맨 위로 올라감
    window.history.replaceState({ ...window.history.state, usr: null }, '')
    maintenanceRef.current?.openNew(requested)
    scrollToSection('maintenance-section')
  }, [loaded, requested])

  // 응답으로 받은 차량으로 캐시 교체. 재조회 불필요
  // 먼저 출발한 재조회(기록 저장 뒤 무효화)가 늦게 도착해 새 값을 옛 값으로 덮지 않게 취소 후 교체
  function replaceVehicle(updated: VehicleResponse) {
    void queryClient.cancelQueries({ queryKey: queryKeys.vehicleDetail(id), exact: true })
    queryClient.setQueryData(queryKeys.vehicleDetail(id), updated)
  }

  if (isPending) {
    return <VehicleDetailSkeleton />
  }

  // 처음부터 못 불러온 경우·지워진 차량은 화면 전체를 오류로. 그 밖의 재조회 실패는 직전 값을 두고 위에 한 줄
  const notFound = error instanceof ApiError && error.status === 404
  if (vehicle === undefined || notFound) {
    return (
      <Page
        back={{ to: '/vehicles', label: t.vehicles.myVehicles }}
        eyebrow={t.eyebrows.garage}
        title={t.vehicles.detail.loadFailed}
      >
        <ErrorText message={errorMessage(error, t, t.vehicles.detail.notFound)} />
      </Page>
    )
  }

  async function handleDelete() {
    // 함께 삭제되는 것을 모두 명시
    if (!(await dialog.confirm(t.vehicles.detail.deleteConfirm, { confirmLabel: t.vehicles.detail.delete, destructive: true }))) {
      return
    }

    setDeleting(true)

    try {
      await deleteVehicle(id)
      navigate('/vehicles', { replace: true })
      // 지운 차량의 캐시가 남지 않게
      queryClient.removeQueries({ queryKey: queryKeys.vehicle(id) })
    } catch (caught) {
      setActionError(errorMessage(caught, t, t.vehicles.detail.deleteFailed))
      // 성공 시 화면 이탈, 실패 시에만 복구
      setDeleting(false)
    }
  }

  /** 기록하기 버튼. 그 카드의 새 기록 폼을 열고 카드 머리까지 스크롤 */
  function startRecord(handle: { openNew: () => void } | null, sectionId: string) {
    handle?.openNew()
    scrollToSection(sectionId)
  }

  // 정비·주유가 차량 값을 바꿨을 수 있음. 주행거리 409 문구는 그 순간 낡으므로 지움
  function clearOdometerConflict() {
    setOdometerConflict(null)
  }

  const bodyType = bodyTypeOf(vehicle.bodyType, vehicle.modelName, vehicle.manufacturer)

  // 공유받은 차는 기록만. 차량 정보·주기·삭제·공유는 주인만(서버 403)
  const isOwner = vehicle.role !== 'MEMBER'

  // 되돌릴 수 없는 동작은 괘선 아래 맨 끝. 채우지 않은 빨간 버튼
  // 한 열로 쌓이면 왼쪽 열 끝이 기록 카드들 위라, 그때는 페이지 맨 아래에 둠(둘 중 하나만 보임)
  // 공유받은 차는 그 자리에 그만두기
  const deleteSection = !isOwner ? (
    <MemberNotice
      vehicleId={vehicle.id}
      ownerNickname={vehicle.ownerNickname ?? ''}
      onLeft={() => {
        navigate('/vehicles', { replace: true })
        queryClient.removeQueries({ queryKey: queryKeys.vehicle(id) })
      }}
    />
  ) : (
    <div className="flex flex-col gap-4 border-t border-border pt-8">
      {actionError !== null && <ErrorText message={actionError} />}

      {/* -ml-3.5: 버튼 안쪽 여백만큼 당겨 글자를 안내문 왼쪽 선에 맞춤 */}
      <div className="flex flex-col items-start gap-2">
        <p className="text-caption text-muted-foreground">{t.vehicles.detail.deleteNote}</p>
        <Button variant="destructive" size="sm" className="-ml-3.5" disabled={deleting} onClick={handleDelete}>
          {deleting ? t.common.deleting : t.vehicles.detail.delete}
        </Button>
      </div>
    </div>
  )

  // 주인만의 카드. 두 열이면 왼쪽 열, 한 열이면 기록 아래
  // CSS 로 숨겨 두 번 그리지 않음. 입력칸 id 가 겹치고 열어 둔 수정 폼이 둘이 됨
  // 응답으로 바로 교체. 재조회 불필요
  const ownerCards = isOwner && (
    <>
      <VehicleInfoForm vehicle={vehicle} onUpdated={replaceVehicle} />
      <ShareCard vehicleId={vehicle.id} />
    </>
  )

  // 가장 자주 누를 입력. 폰에서 주행거리 갱신·차량 정보 아래 네 번째 칸으로 밀리지 않게 두 자리에 둠
  const quickRecord = (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{t.vehicles.detail.quickTitle}</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Button
          variant="secondary"
          className="h-12 justify-start gap-2.5"
          onClick={() => startRecord(maintenanceRef.current, 'maintenance-section')}
        >
          <Wrench aria-hidden="true" />
          {t.vehicles.detail.recordService}
          <Plus className="ml-auto text-muted-foreground" aria-hidden="true" />
        </Button>
        <Button
          variant="secondary"
          className="h-12 justify-start gap-2.5"
          onClick={() => startRecord(fuelRef.current, 'fuel-section')}
        >
          {vehicle.powertrain === 'ELECTRIC' ? <PlugZap aria-hidden="true" /> : <Fuel aria-hidden="true" />}
          {t.vehicles.detail.recordFuel[vehicle.powertrain]}
          <Plus className="ml-auto text-muted-foreground" aria-hidden="true" />
        </Button>
        <Button
          variant="secondary"
          className="h-12 justify-start gap-2.5"
          onClick={() => startRecord(expenseRef.current, 'expense-section')}
        >
          <Receipt aria-hidden="true" />
          {t.vehicles.detail.recordExpense}
          <Plus className="ml-auto text-muted-foreground" aria-hidden="true" />
        </Button>
      </CardContent>
    </Card>
  )

  return (
    // 머리말은 Page 담당
    <Page
      back={{ to: '/vehicles', label: t.vehicles.myVehicles }}
      // 차량 식별은 번호판
      eyebrow={vehicle.plateNumber}
      title={`${vehicle.manufacturer} ${vehicle.modelName}`}
      description={
        [
          vehicle.modelYear === null ? t.vehicles.unknownYear : t.vehicles.modelYear(vehicle.modelYear),
          vehicle.ownerNickname === null ? null : t.shares.sharedBy(vehicle.ownerNickname),
        ]
          .filter((part) => part !== null)
          .join(' · ')
      }
    >
      {error !== null && <ErrorText message={errorMessage(error, t, t.vehicles.detail.loadFailed)} />}

      <VehiclePicture vehicle={vehicle} editable={isOwner} onUpdated={replaceVehicle}>
        {/* 종류를 모르는 차는 그림 없이. 차량 정보에서 고르면 나타남 */}
        {bodyType !== null && (
          <CarStage
            bodyType={bodyType}
            color={paintOf(vehicle)}
            className="h-52 w-full sm:h-72"
          />
        )}
      </VehiclePicture>

      {/* 이 차의 지금과 앞길 한 장. 두 열보다 먼저, 화면 폭 전체로 */}
      <DistanceRoad vehicleId={vehicle.id} odometer={vehicle.odometer} />

      {/*
        왼쪽 현재 상태, 오른쪽 이력·다음 정비
        minmax(0,1fr)·grid-cols-1: 긴 메모·모델명의 격자 넘침 방지
      */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-16">
        {/* 화면에 고정(sticky)하지 않음. 열이 화면보다 길어 아래 카드가 잘린 채 멈춰 있게 됨 */}
        <div className="flex flex-col gap-8 lg:gap-10">
          <OdometerHero odometer={vehicle.odometer} />

          <div className="lg:hidden">{quickRecord}</div>

          {/*
            차량 주행거리를 key 로. 정비·주유로 값이 오르면 폼 재생성, 옛 값 저장 방지
            접두사: 형제 key 충돌 방지
          */}
          <OdometerForm
            key={`odometer-form-${vehicle.odometer}`}
            vehicle={vehicle}
            onUpdated={(updated) => {
              replaceVehicle(updated)
              // 지남 판정이 차량의 현재 주행거리 기준
              void queryClient.invalidateQueries({ queryKey: queryKeys.nextServices(id) })
            }}
            conflict={odometerConflict}
            onConflict={(message) => {
              setOdometerConflict(message === null ? null : { message, staleOdometer: vehicle.odometer })
              // 다른 곳에서 값이 오름. 최신 값을 받아 입력 기준도 맞춤
              if (message !== null) {
                void queryClient.invalidateQueries({ queryKey: queryKeys.vehicleDetail(id) })
                void queryClient.invalidateQueries({ queryKey: queryKeys.nextServices(id) })
              }
            }}
          />

          {twoColumns && ownerCards}

          {/* 넓은 화면은 왼쪽 열 끝 */}
          <div className="hidden lg:block">{deleteSection}</div>
        </div>

        <div className="flex min-w-0 flex-col gap-10">
          {/*
            재조회는 캐시 무효화. 카드를 다시 만들지 않아 열어 둔 폼·필터·페이지 유지
            타던 차의 첫 단계 안내. 다 끝나면 스스로 사라짐
          */}
          <GettingStartedCard
            vehicle={vehicle}
            onServicesSaved={() => {
              clearOdometerConflict()
              // 다른 종류로 저장된 기록이 안 보이면 실패로 오해. 첫 장·전체로
              setMaintenanceView(ALL_MAINTENANCE)
              // 그때 주행거리를 적었다면 차량 값이 올랐을 수 있음
              void invalidateAfterMaintenance(queryClient, id)
            }}
          />

          {/* 넓은 화면은 오른쪽 열 맨 위. 폰은 왼쪽 열의 주행거리 바로 아래(같은 카드, 한쪽만 보임) */}
          <div className="hidden lg:block">{quickRecord}</div>

          {/* 계산 결과. 입력칸이 없다는 것을 묶음 이름으로 먼저 말함 */}
          <Group
            id="auto-group"
            icon={<Sparkles aria-hidden="true" />}
            title={t.vehicles.detail.autoGroup}
            hint={t.vehicles.detail.autoGroupHint}
          >
            <NextServiceCard vehicleId={vehicle.id} canEditIntervals={isOwner} />
            <FuelSummaryCard vehicleId={vehicle.id} powertrain={vehicle.powertrain} />
            <AnnualReportCard vehicleId={vehicle.id} />
          </Group>

          {/* 직접 적는 앞날. 계산도 이력도 아니라 따로 묶음 */}
          <Group
            id="schedule-group"
            icon={<CalendarClock aria-hidden="true" />}
            title={t.vehicles.detail.scheduleGroup}
            hint={t.vehicles.detail.scheduleGroupHint}
          >
            <RenewalCard vehicleId={vehicle.id} />
          </Group>

          <Group
            id="record-group"
            icon={<Wrench aria-hidden="true" />}
            title={t.vehicles.detail.recordGroup}
            hint={t.vehicles.detail.recordGroupHint}
          >
            {/* 기록하기 버튼이 스크롤해 오는 자리 */}
            <div id="maintenance-section" className="scroll-mt-28">
              <MaintenanceSection
                ref={maintenanceRef}
                vehicleId={vehicle.id}
                currency={vehicle.currency}
                currentOdometer={vehicle.odometer}
                view={maintenanceView}
                onViewChange={setMaintenanceView}
                onChanged={clearOdometerConflict}
              />
            </div>

            {/* 시작하기 카드·기록하기 버튼이 스크롤해 오는 자리 */}
            {/* tabIndex -1: 스크롤과 함께 포커스도 옮기려면 필요 */}
            <div id="fuel-section" tabIndex={-1} className="scroll-mt-28 outline-none">
              <FuelSection
                ref={fuelRef}
                vehicleId={vehicle.id}
                powertrain={vehicle.powertrain}
                fuelType={vehicle.fuelType}
                currency={vehicle.currency}
                currentOdometer={vehicle.odometer}
                onChanged={clearOdometerConflict}
              />
            </div>
            <div id="expense-section" tabIndex={-1} className="scroll-mt-28 outline-none">
              <ExpenseSection ref={expenseRef} vehicleId={vehicle.id} currency={vehicle.currency} />
            </div>
          </Group>

          {/* 한 열이면 기록 아래, 삭제 바로 위. 가끔 고치는 카드가 다음 정비·시작하기를 밀어내지 않게 */}
          {!twoColumns && ownerCards}

          {/* 좁은 화면은 페이지 맨 아래 */}
          <div className="lg:hidden">{deleteSection}</div>
        </div>
      </div>
    </Page>
  )
}

/** 오른쪽 열의 묶음. 이름과 한 줄 설명으로 자동 계산과 직접 적는 곳을 가름 */
function Group({
  id,
  icon,
  title,
  hint,
  children,
}: {
  id: string
  icon: ReactNode
  title: string
  hint: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-5">
      <div className="flex items-start gap-3 px-1">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-sunken text-muted-foreground [&_svg]:size-3.5">
          {icon}
        </span>
        <div className="flex flex-col gap-0.5">
          <p id={`${id}-title`} className="text-body font-semibold text-strong">
            {title}
          </p>
          <p className="text-caption text-muted-foreground">{hint}</p>
        </div>
      </div>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  )
}

/** 폼이 그려지고 자동 포커스가 끝난 뒤에 카드 머리로 */
function scrollToSection(sectionId: string) {
  requestAnimationFrame(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(sectionId)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  })
}

function VehicleDetailSkeleton() {
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-5">
        <Skeleton className="h-4 w-20" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-16">
        <div className="flex flex-col gap-8">
          <Skeleton className="h-13 w-48" />
          <Skeleton className="h-40" />
        </div>
        <div className="flex flex-col gap-6">
          <Skeleton className="h-64" />
          <Skeleton className="h-72" />
        </div>
      </div>
    </div>
  )
}
