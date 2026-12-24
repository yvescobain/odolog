import { useEffect } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { useParams, useSearchParams } from 'react-router'

import { annualReportQuery } from '@/features/reports/api/annualReportQuery'
import { ReportBody } from '@/features/reports/components/ReportBody'
import { errorMessage } from '@/shared/i18n/errorMessage'
import { useI18n } from '@/shared/i18n/I18nContext'
import { todayString } from '@/shared/lib/format'
import { MIN_RECORD_DATE } from '@/shared/lib/limits'
import { Button } from '@/shared/ui/base/button'
import { NativeSelect } from '@/shared/ui/form/native-select'
import { Page } from '@/shared/ui/layout/page'
import { ErrorText, Skeleton } from '@/shared/ui/state'

/** 차 한 대의 한 해를 한 장으로. 인쇄 모양은 index.css 의 @media print */
export function AnnualReportPage() {
  const { vehicleId = '' } = useParams<{ vehicleId: string }>()
  const [params, setParams] = useSearchParams()
  const { t, timeZone } = useI18n()
  const thisYear = Number(todayString(timeZone).slice(0, 4))
  const year = readYear(params.get('year'), thisYear)

  // 해를 바꾸는 동안 앞 해를 그대로. 제목의 해는 받은 내용의 것이라 숫자와 어긋나지 않음
  const { data, error, isPlaceholderData } = useQuery({
    ...annualReportQuery(vehicleId, year),
    placeholderData: keepPreviousData,
  })
  const shownYear = data?.year ?? year
  const fileName =
    data === undefined
      ? null
      : `${t.app.name} ${data.year} ${data.vehicle.manufacturer} ${data.vehicle.modelName} ${data.vehicle.plateNumber}`

  // 브라우저는 문서 제목을 PDF 파일 이름으로 씀. 단축키(Cmd+P)로 열어도 같게
  useEffect(() => {
    if (fileName === null) return
    let original: string | null = null
    const before = () => {
      original ??= document.title
      document.title = fileName
    }
    const after = () => {
      if (original !== null) document.title = original
      original = null
    }
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      after()
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [fileName])

  // 실패해도 다른 해로 옮길 수 있게 지금 해와 올해는 늘
  const years = data?.years.includes(year) === true ? data.years : [...new Set([thisYear, year])]

  return (
    <Page
      back={{ to: `/vehicles/${vehicleId}`, label: t.reports.back }}
      eyebrow={data?.vehicle.plateNumber ?? t.eyebrows.garage}
      title={t.reports.title(shownYear)}
      description={data === undefined ? undefined : `${data.vehicle.manufacturer} ${data.vehicle.modelName}`}
      action={
        <div className="flex items-center gap-2">
          <label htmlFor="report-year" className="sr-only">
            {t.reports.yearLabel}
          </label>
          <NativeSelect
            id="report-year"
            value={String(year)}
            // replace: 해를 여러 번 바꿔도 뒤로가기 한 번이면 차량으로
            onChange={(value) => setParams({ year: value }, { replace: true })}
          >
            {years.map((option) => (
              <option key={option} value={option}>
                {t.reports.year(option)}
              </option>
            ))}
          </NativeSelect>
          <Button disabled={data === undefined || isPlaceholderData} onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            {t.reports.savePdf}
          </Button>
        </div>
      }
    >
      {error !== null && <ErrorText message={errorMessage(error, t, t.reports.loadFailed)} />}
      {data === undefined && error === null && (
        <div className="flex flex-col gap-8">
          <Skeleton className="h-40" />
          <Skeleton className="h-72" />
        </div>
      )}
      {data !== undefined && <ReportBody report={data} />}
    </Page>
  )
}

/** 주소의 해. 없거나 볼 수 없는 값이면 올해 */
function readYear(value: string | null, thisYear: number) {
  const year = value !== null && /^\d{4}$/.test(value) ? Number(value) : thisYear
  return year > thisYear || year < Number(MIN_RECORD_DATE.slice(0, 4)) ? thisYear : year
}
