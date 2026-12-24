import { useState } from 'react'
import { CalendarClock, Fuel, Gauge, Wrench } from 'lucide-react'
import { Link } from 'react-router'

import { GUIDES } from '@/app/guide/content'
import { Button } from '@/shared/ui/base/button'
import { Companion } from '@/shared/ui/companion'
import type { CompanionMood } from '@/shared/ui/companion'
import { keepDraftLook, readDraftLook } from '@/shared/ui/companion-look'
import type { CompanionLook } from '@/shared/ui/companion-look'
import { CompanionPicker } from '@/shared/ui/companion-picker'
import { useMediaQuery } from '@/shared/lib/hooks/useMediaQuery'
import { useI18n } from '@/shared/i18n/I18nContext'

// 소개 화면. 비로그인 전용(갈림은 HomePage)
// API 없는 조립 화면이라 app/ 소속
export function LandingPage() {
  // 맨 위와 꾸미기 무대가 같은 캐릭터. 다시 와도 만지던 그대로
  const [look, setLook] = useState<CompanionLook>(() => readDraftLook() ?? { shape: 'DROP', color: 'AUTO' })

  function change(next: CompanionLook) {
    setLook(next)
    keepDraftLook(next)
  }

  return (
    // 앱 화면보다 넓게. 글이 넓어지는 게 아니라 좌우 두 덩어리 사이가 벌어짐
    <div data-wide-page className="flex flex-col gap-24 sm:gap-40">
      <Hero look={look} />
      <CompanionStudio look={look} onChange={change} />
      <Highlights />
      <Preview />
      <Questions />
      <Closing />
    </div>
  )
}

function Hero({ look }: { look: CompanionLook }) {
  const { t } = useI18n()
  const wide = useMediaQuery('(min-width: 64rem)')

  return (
    // 가로 자르기: 캐릭터 캔버스가 제 크기보다 넓어 좁은 창에서 가로 스크롤이 생김
    // 넓으면 왼쪽 글, 오른쪽 캐릭터. 좁으면 캐릭터가 위로 와 가운데 정렬
    <section className="flex flex-col-reverse items-center gap-10 overflow-x-clip text-center lg:grid lg:min-h-[34rem] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-24 lg:text-left">
      <div className="flex flex-col items-center gap-8 lg:items-start">
        {/* 무엇인지 한 줄로. 큰 제목만으로는 차계부인지 알 수 없음(검색도) */}
        <p className="text-body font-medium text-muted-foreground">{t.landing.tag}</p>

        {/* 두 마디를 각각 한 덩어리로. 좁은 화면에서도 앞 마디의 끝과 뒤 마디가 한 줄에 섞이지 않게 */}
        <h1 className="text-[clamp(2.75rem,1.4rem+5.2vw,6rem)] leading-[1.02] font-semibold tracking-[-0.045em] text-strong">
          <span className="block text-balance">{t.landing.headline1}</span>{' '}
          <span className="block text-balance">{t.landing.headline2}</span>
        </h1>

        <p className="max-w-xl text-[1.125rem] leading-relaxed text-pretty whitespace-pre-line text-muted-foreground sm:text-[1.25rem]">
          {t.landing.lede}
        </p>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <Button size="lg" render={<Link to="/signup" />}>
            {t.landing.start}
          </Button>
          <Button size="lg" variant="ghost" render={<Link to="/login" />}>
            {t.landing.login}
          </Button>
        </div>
      </div>

      {/* 크기는 폭마다 하나만 그림. 두 번 그리면 캔버스도 둘 */}
      <div className="flex min-h-38 justify-center lg:min-h-80">
        <Companion mood="awake" size={wide ? 320 : 152} look={look} />
      </div>
    </section>
  )
}

// 표정이 뜻하는 상태. 문구는 t.landing.companion.moods 의 같은 키
const MOODS = ['asleep', 'awake', 'happy'] as const satisfies readonly CompanionMood[]

/** 가입 전에 바로 만져 보는 꾸미기. 고른 것은 가입할 때 계정으로 */
function CompanionStudio({ look, onChange }: { look: CompanionLook; onChange: (look: CompanionLook) => void }) {
  const { t } = useI18n()
  const [mood, setMood] = useState<CompanionMood>('awake')
  const words = t.landing.companion

  return (
    <section aria-labelledby="companion-studio" className="flex flex-col gap-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <h2 id="companion-studio" className="text-headline text-balance text-strong">
          {words.title}
        </h2>
        <p className="max-w-lg text-lede text-muted-foreground">{words.body}</p>
      </div>

      <div className="grid overflow-hidden rounded-2xl border border-border bg-card shadow-glass sm:rounded-3xl lg:grid-cols-2">
        {/* 무대. 상태를 누르면 그 표정으로 */}
        <div className="flex flex-col items-center justify-center gap-8 border-b border-border bg-background px-5 py-12 sm:py-16 lg:border-r lg:border-b-0">
          {/* 높이는 클래스로. 미리 그린 HTML 에는 style 이 없어(CSP) 그림이 올 때 아래가 밀림 */}
          <div className="min-h-52">
            <Companion mood={mood} size={208} look={look} />
          </div>
          <div role="group" aria-label={words.moodLabel} className="flex flex-wrap justify-center gap-2">
            {MOODS.map((option) => (
              <Button
                key={option}
                size="sm"
                variant={mood === option ? 'secondary' : 'ghost'}
                aria-pressed={mood === option}
                onClick={() => setMood(option)}
              >
                {words.moods[option]}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-center gap-8 p-6 sm:p-10 xl:p-16">
          <CompanionPicker look={look} onChange={onChange} />
          <div className="flex flex-col items-start gap-3">
            <Button size="lg" variant="secondary" render={<Link to="/signup" />}>
              {words.start}
            </Button>
            <p className="text-caption text-muted-foreground">{words.keep}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

// 문구는 t.landing.highlights 의 같은 키
const HIGHLIGHTS = [
  { key: 'maintenance', Icon: Wrench },
  { key: 'next', Icon: CalendarClock },
  { key: 'fuel', Icon: Fuel },
  { key: 'odometer', Icon: Gauge },
] as const

function Highlights() {
  const { t } = useI18n()

  return (
    // 상자 없이 간격으로만 나눔. sm 2×2, lg 한 줄
    <section className="reveal grid gap-x-16 gap-y-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-12 xl:gap-x-20">
      {HIGHLIGHTS.map(({ key, Icon }) => (
        <div key={key} className="flex flex-col gap-3 border-t border-border pt-7">
          <Icon className="mb-3 size-6 text-strong" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-section text-strong">{t.landing.highlights[key].title}</h2>
          <p className="text-body leading-relaxed text-balance text-muted-foreground">{t.landing.highlights[key].body}</p>
        </div>
      ))}
    </section>
  )
}

function Preview() {
  const { t, f } = useI18n()

  // 예시 값도 보는 사람의 단위·날짜 표기로
  const rows = [
    [t.landing.previewAverage, f.efficiency(13.4, 1)],
    [t.serviceTypes.ENGINE_OIL, `${f.distance(50_000)}${t.maintenance.next.or}${f.date('2027-01-15')}`],
    [t.serviceTypes.TRANSMISSION_FLUID, `${f.distance(105_000)}${t.maintenance.next.or}${f.date('2030-06-02')}`],
  ]

  return (
    <section className="reveal grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-24">
      <div className="flex flex-col items-center gap-4 text-center lg:items-start lg:text-left">
        <h2 className="text-headline text-balance text-strong">{t.landing.previewTitle}</h2>
        <p className="max-w-md text-lede text-balance text-muted-foreground">
          {t.landing.previewBody}
        </p>
      </div>

      {/* 캡처 대신 같은 토큰으로 다시 그린 미리보기. 디자인 변경에 자동 반영 */}
      <div className="mx-auto w-full max-w-2xl rounded-2xl border border-border bg-card p-3 shadow-glass sm:rounded-3xl sm:p-4">
        <div className="flex flex-col gap-8 rounded-xl border border-border bg-sunken p-6 sm:p-8">
          <div className="flex flex-col gap-1.5">
            <p className="text-eyebrow text-muted-foreground uppercase">{t.landing.previewPlate}</p>
            <p className="text-section text-strong">{t.landing.previewModel}</p>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-[2.75rem] leading-none font-semibold tracking-[-0.045em] text-strong">
              {f.distanceNumber(45_000)}
            </span>
            <span className="text-caption text-muted-foreground">{f.distanceUnit}</span>
          </div>

          {/* 실제 화면처럼 이력 있는 종류만 표시 */}
          <ul className="divide-y divide-border border-t border-border">
            {rows.map(([type, next]) => (
              <li key={type} className="flex items-baseline justify-between gap-4 py-3.5">
                <span className="text-body text-strong">{type}</span>
                <span className="text-right text-caption tabular-nums text-muted-foreground">
                  {next}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function Questions() {
  const { t, language } = useI18n()

  return (
    <section className="reveal grid grid-cols-1 gap-10 border-t border-border pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-24">
      <h2 className="text-headline text-strong">{t.landing.faqTitle}</h2>
      <div className="flex flex-col gap-10">
        <dl className="flex flex-col divide-y divide-border">
          {t.landing.faq.map(({ q, a }) => (
            <div key={q} className="flex flex-col gap-2 py-6 first:pt-0 last:pb-0">
              <dt className="text-section text-strong">{q}</dt>
              <dd className="max-w-[60ch] text-body leading-relaxed text-muted-foreground">{a}</dd>
            </div>
          ))}
        </dl>
        {/* 읽을거리는 한국어뿐 */}
        {language === 'KO' && (
          <nav aria-label="차계부 안내" className="flex flex-wrap gap-x-6 gap-y-3 text-body">
            {GUIDES.map(({ path, title }) => (
              <Link key={path} to={path} className="text-strong underline underline-offset-4 transition-opacity duration-200 ease-apple hover:opacity-70">
                {title}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </section>
  )
}

function Closing() {
  const { t } = useI18n()

  return (
    <section className="reveal flex flex-col items-center gap-7 border-t border-border pt-24 text-center">
      <h2 className="max-w-2xl text-headline text-balance text-strong">{t.landing.closing}</h2>

      <Button size="lg" render={<Link to="/signup" />}>
        {t.landing.start}
      </Button>

      <p className="text-caption text-muted-foreground">
        {t.landing.haveAccount}{' '}
        <Link
          to="/login"
          className="text-strong transition-opacity duration-200 ease-apple hover:opacity-70"
        >
          {t.landing.login}
        </Link>
      </p>
    </section>
  )
}
