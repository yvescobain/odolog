import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

import { cn } from '@/shared/ui/cn'
import { controlClassName } from '@/shared/ui/form/control'
import { useHintId } from '@/shared/ui/form/field-context'
import { useI18n } from '@/shared/i18n/I18nContext'
import { todayString } from '@/shared/lib/format'
import {
  join,
  lastSelectableDay,
  lastSelectableMonth,
  parse,
  partOrder,
} from '@/shared/ui/form/date-parts'
import type { DatePart } from '@/shared/ui/form/date-parts'
import { WheelPicker } from '@/shared/ui/form/wheel-picker'
import { WHEEL_ROW } from '@/shared/ui/form/wheel-size'
import { MIN_RECORD_DATE } from '@/shared/lib/limits'

const YEARS_BACK = 20

const MIN_YEAR = Number(MIN_RECORD_DATE.slice(0, 4))

/** 휠이 보여 주는 날짜. 빈 값은 오늘, 범위 밖은 max 이하로 절단 */
function shownDate(value: string, max: string, timeZone: string) {
  const parsed = parse(value, timeZone)
  return join(Math.min(parsed.year, parse(max).year), parsed.month, parsed.day, max)
}

/** 년·월·일 휠 세 칸. 터치·데스크톱 공용 */
function DateWheels({
  id,
  value,
  max,
  onChange,
}: {
  id: string
  value: string
  /** 고를 수 있는 마지막 날. 네이티브 칸의 max 와 같은 값 */
  max: string
  onChange: (value: string) => void
}) {
  const { t, locale, timeZone } = useI18n()
  const wheelRef = useRef<HTMLDivElement>(null)
  const lastYear = parse(max).year
  const shown = shownDate(value, max, timeZone)
  const { year, month, day } = parse(shown, timeZone)

  // 열 때의 해는 계속 목록에. 오래된 해에서 고르는 순간 목록 앞이 잘리면 휠이 엉뚱하게 굴러감
  const [openedYear] = useState(year)
  // 칸 목록도 max 까지만
  // 오늘에서 20년 전부터, 현재 값이 더 오래됐으면 그 해까지 확장. 앞날을 받는 칸도 지난해를 고를 수 있게 오늘 기준
  // 1900 아래로는 안 내려감. 데스크톱에서 연도를 치는 도중의 0002 같은 값
  const firstYear = Math.max(MIN_YEAR, Math.min(parse(todayString(timeZone)).year - YEARS_BACK, openedYear, year))
  const columns: Record<DatePart, { label: string; values: number[]; value: number; pick: (next: number) => string }> = {
    year: {
      label: t.dateWheel.year,
      values: Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i),
      value: year,
      pick: (next) => join(next, month, day, max),
    },
    month: {
      label: t.dateWheel.month,
      values: Array.from({ length: lastSelectableMonth(year, max) }, (_, i) => i + 1),
      value: month,
      pick: (next) => join(year, next, day, max),
    },
    day: {
      label: t.dateWheel.day,
      values: Array.from({ length: lastSelectableDay(year, month, max) }, (_, i) => i + 1),
      value: day,
      pick: (next) => join(year, month, next, max),
    },
  }

  return (
    // 펼침 연출. 닫을 때는 없음
    // 다 펼친 뒤 휠을 화면 안으로. 연 순간은 높이가 0 이라 이미 보인다고 판단함
    // block: 'nearest' 로 필요할 때만 이동. 줄인 동작에서도 0.01ms 연출이라 끝 이벤트는 옴
    <div
      id={id}
      className="form-open"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) {
          wheelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        }
      }}
    >
      <div>
        <div ref={wheelRef} className="relative mt-2 flex rounded-xl border border-border bg-fill">
          {/* 가운데 선택 띠. pointer-events 없음 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1.5 top-1/2 -translate-y-1/2 rounded-lg border border-border bg-wash"
            style={{ height: WHEEL_ROW }}
          />

          {/* 칸 순서는 로케일. 한국 년·월·일, 미국 월·일·년 */}
          {partOrder(locale).map((part) => (
            <WheelPicker
              key={part}
              // 접미사가 없는 언어(영어)는 칸 이름을 스크린리더용으로
              suffix={columns[part].label}
              ariaLabel={columns[part].label || part}
              values={columns[part].values}
              value={columns[part].value}
              onChange={(next) => onChange(columns[part].pick(next))}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * 날짜 입력. 터치면 휠만, 아니면 직접 치는 칸 + 휠을 여는 버튼
 * 판단은 matchMedia('(pointer: coarse)')
 */
export function DateInput({
  id,
  value,
  onChange,
  required,
  ariaLabel,
  yearsAhead,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  /** 네이티브 입력 전용. 휠은 빈 값 불가 */
  required?: boolean
  /** label 로 이름을 줄 수 없는 자리 전용 */
  ariaLabel?: string
  /** 앞날을 받는 칸(마감일). 오늘에서 이만큼 뒤 해의 전년 말까지. 서버 상한(오늘 + n년)을 넘지 않게 */
  yearsAhead?: number
}) {
  const { t, f, timeZone } = useI18n()
  const hintId = useHintId(id)
  const [open, setOpen] = useState(false)
  const wheelsId = useId()
  // 초기값은 useState 초기화 함수에서. 첫 프레임 컴포넌트 교체 방지
  const [coarse, setCoarse] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  // 상한은 계정 시간대의 오늘(서버 미래 판정과 같은 선). 단 처음 받은 날짜가 더 늦으면 그날까지
  // 시간대를 서쪽으로 바꾸면 저장된 오늘이 '내일'이 되어, 날짜를 안 고친 수정까지 막힘
  const [initialValue] = useState(value)
  const today = todayString(timeZone)
  const max =
    yearsAhead !== undefined
      ? `${Number(today.slice(0, 4)) + yearsAhead - 1}-12-31`
      : initialValue > today
        ? initialValue
        : today

  useEffect(() => {
    // 포인터 종류 변경 추적
    const query = window.matchMedia('(pointer: coarse)')
    const onChangeQuery = (event: MediaQueryListEvent) => setCoarse(event.matches)

    query.addEventListener('change', onChangeQuery)
    return () => query.removeEventListener('change', onChangeQuery)
  }, [])

  const shown = shownDate(value, max, timeZone)
  const wheels = open && <DateWheels id={wheelsId} value={value} max={max} onChange={onChange} />

  if (!coarse) {
    return (
      <div className="flex flex-col">
        <div className="relative">
          <input
            id={id}
            type="date"
            required={required}
            aria-label={ariaLabel}
            aria-describedby={hintId}
            // 아래는 서버 하한(1900년)
            min={MIN_RECORD_DATE}
            max={max}
            // 브라우저 달력 아이콘 자리에 휠 버튼. 둘 다 두면 무엇을 눌러야 할지 헷갈림
            className={cn(controlClassName, 'pr-24 [&::-webkit-calendar-picker-indicator]:hidden')}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          <button
            type="button"
            aria-expanded={open}
            aria-controls={open ? wheelsId : undefined}
            className="absolute inset-y-1 right-1 flex items-center gap-1 rounded-md px-2.5 text-caption text-muted-foreground outline-none transition-colors duration-200 ease-apple hover:text-strong focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => {
              // 비운 칸이면 휠에 보이는 오늘을 넣음. 보이는 값 = 저장되는 값
              if (!open && value === '') onChange(shown)
              setOpen(!open)
            }}
          >
            {open ? t.dateWheel.done : t.dateWheel.change}
            <ChevronDown
              className={cn('size-3.5 transition-transform duration-200 ease-apple', open && 'rotate-180')}
              aria-hidden="true"
            />
          </button>
        </div>
        {wheels}
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      {/* 닫힌 상태는 입력창 모양의 button. Field 의 htmlFor 연결 유지 */}
      <button
        id={id}
        type="button"
        aria-expanded={open}
        aria-label={ariaLabel === undefined ? undefined : `${ariaLabel}, ${f.date(shown)}`}
        // label 로 이름을 받으면 그 이름이 버튼 글자(날짜)를 가림. 날짜와 도움말은 설명으로 읽힘
        aria-describedby={[`${id}-value`, hintId].filter(Boolean).join(' ')}
        className={cn(controlClassName, 'flex items-center justify-between text-left')}
        onClick={() => setOpen((current) => !current)}
      >
        <span id={`${id}-value`} className="tabular-nums">
          {f.date(shown)}
        </span>
        <span className="text-caption text-muted-foreground">
          {open ? t.dateWheel.done : t.dateWheel.change}
        </span>
      </button>
      {wheels}
    </div>
  )
}
