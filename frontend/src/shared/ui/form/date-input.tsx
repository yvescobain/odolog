import { useEffect, useId, useRef, useState } from 'react'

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
import { MIN_RECORD_DATE } from '@/shared/lib/limits'

/** 한 칸 높이(px). 스크롤 위치 ↔ 인덱스 변환 기준 */
const ITEM_HEIGHT = 40
/** 보이는 칸 수. 홀수라 가운데가 선택 자리 */
const VISIBLE = 5
const PAD = ((VISIBLE - 1) / 2) * ITEM_HEIGHT

const YEARS_BACK = 20

/**
 * 드럼 휠 날짜 선택기. 터치 전용
 * 드래그는 세로 스크롤, 칸 맞춤은 scroll-snap
 */
function DateWheel({
  id,
  value,
  max,
  onChange,
  ariaLabel,
  hintId,
}: {
  id: string
  value: string
  /** 고를 수 있는 마지막 날. 데스크톱의 max 와 같은 값 */
  max: string
  onChange: (value: string) => void
  ariaLabel?: string
  hintId?: string
}) {
  const { t, f, locale, timeZone } = useI18n()
  const [open, setOpen] = useState(false)
  const wheelRef = useRef<HTMLDivElement>(null)
  const lastYear = parse(max).year
  // 빈 값은 오늘, 선택 범위 밖은 max 이하로 절단한 값을 보여 줌
  const parsed = parse(value, timeZone)
  const shown = join(Math.min(parsed.year, lastYear), parsed.month, parsed.day, max)
  const { year, month, day } = parse(shown, timeZone)

  // 칸 목록도 max 까지만
  // 오늘에서 20년 전부터, 현재 값이 더 오래됐으면 그 해까지 확장. 앞날을 받는 칸도 지난해를 고를 수 있게 오늘 기준
  const firstYear = Math.min(parse(todayString(timeZone)).year - YEARS_BACK, year)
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

      {open && (
        // 펼침 연출. 닫을 때는 없음
        // 다 펼친 뒤 휠을 화면 안으로. 연 순간은 높이가 0 이라 이미 보인다고 판단함
        // block: 'nearest' 로 필요할 때만 이동. 줄인 동작에서도 0.01ms 연출이라 끝 이벤트는 옴
        <div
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
                style={{ height: ITEM_HEIGHT }}
              />

              {/* 칸 순서는 로케일. 한국 년·월·일, 미국 월·일·년 */}
              {partOrder(locale).map((part) => (
                <WheelColumn
                  key={part}
                  // 접미사가 없는 언어(영어)는 칸 이름을 스크린리더용으로
                  label={columns[part].label}
                  ariaLabel={columns[part].label || part}
                  values={columns[part].values}
                  value={columns[part].value}
                  onChange={(next) => onChange(columns[part].pick(next))}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function WheelColumn({
  label,
  ariaLabel,
  values,
  value,
  onChange,
}: {
  label: string
  ariaLabel: string
  values: number[]
  value: number
  onChange: (value: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const index = values.indexOf(value)
  // 옵션 id 접두사. 화면 낭독기가 지금 값을 읽게 aria-activedescendant 로 가리킴
  const optionId = useId()

  // 최신 확정 함수를 ref 로. 렌더마다 구독을 다시 걸면 대기 중인 타이머가 지워져 값이 안 바뀜
  const commitRef = useRef<() => void>(() => {})
  useEffect(() => {
    commitRef.current = () => {
      const el = ref.current
      if (el === null) return

      const next = values[Math.round(el.scrollTop / ITEM_HEIGHT)]
      if (next !== undefined && next !== value) {
        onChange(next)
      }
    }
  })

  // 값 변경 시 해당 위치로 스크롤. 일수 보정 때만 실제 이동
  useEffect(() => {
    const el = ref.current
    if (el === null || index < 0) return

    const top = index * ITEM_HEIGHT
    if (Math.abs(el.scrollTop - top) > 1) {
      el.scrollTop = top
    }
  }, [index])

  useEffect(() => {
    const el = ref.current
    if (el === null) return

    // scrollend(없으면 마지막 scroll 후 대기) 시점에 확정. 도중 커밋 방지. 구독은 한 번
    const commit = () => commitRef.current()
    if ('onscrollend' in window) {
      el.addEventListener('scrollend', commit)
      return () => el.removeEventListener('scrollend', commit)
    }

    let timer = 0
    const onScroll = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(commit, 120)
    }
    el.addEventListener('scroll', onScroll)
    return () => {
      window.clearTimeout(timer)
      el.removeEventListener('scroll', onScroll)
    }
  }, [])

  function handleKeyDown(event: React.KeyboardEvent) {
    // 키보드 조작 지원
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return

    event.preventDefault()
    const next = values[index + step]
    if (next !== undefined) onChange(next)
  }

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={ariaLabel}
      aria-activedescendant={index < 0 ? undefined : `${optionId}-${value}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      // overscroll-contain 필수. 바깥 페이지로의 스크롤 연쇄 차단
      className="flex-1 snap-y snap-mandatory overflow-y-scroll overscroll-contain rounded-lg outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-scrollbar]:hidden"
      style={{ height: VISIBLE * ITEM_HEIGHT, paddingBlock: PAD }}
    >
      {values.map((entry) => (
        <div
          key={entry}
          id={`${optionId}-${entry}`}
          role="option"
          aria-selected={entry === value}
          // 스크롤 대신 탭으로도 고름. 화면 낭독기의 두 번 탭이 여기로 옴
          onClick={() => onChange(entry)}
          className={cn(
            'flex snap-center items-center justify-center text-base tabular-nums transition-colors duration-200 ease-apple',
            // 고르지 않은 값도 탭으로 고르는 글자라 faint 대신 muted(DESIGN 2번)
            entry === value ? 'text-strong' : 'text-muted-foreground',
          )}
          style={{ height: ITEM_HEIGHT }}
        >
          {entry}
          {label !== '' && <span className="ml-0.5 text-unit text-muted-foreground">{label}</span>}
        </div>
      ))}
    </div>
  )
}

/**
 * 날짜 입력. 터치면 드럼 휠, 아니면 네이티브 date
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
  const { timeZone } = useI18n()
  const hintId = useHintId(id)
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

  if (!coarse) {
    return (
      <input
        id={id}
        type="date"
        required={required}
        aria-label={ariaLabel}
        aria-describedby={hintId}
        // 아래는 서버 하한(1900년)
        min={MIN_RECORD_DATE}
        max={max}
        className={controlClassName}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }

  return <DateWheel id={id} value={value} max={max} onChange={onChange} ariaLabel={ariaLabel} hintId={hintId} />
}
