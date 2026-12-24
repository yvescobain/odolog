import { Link } from 'react-router'

import { GUIDES, INTERVALS } from '@/app/guide/content'
import type { Guide } from '@/app/guide/content'
import { FuelCalculator } from '@/app/guide/FuelCalculator'
import { useAuth } from '@/features/auth/context/AuthContext'
import { ko } from '@/shared/i18n/messages/ko'
import { Button } from '@/shared/ui/base/button'
import { Page } from '@/shared/ui/layout/page'

/** 검색으로 들어온 사람이 읽는 글. 로그인과 무관, 한국어뿐 */
export function GuidePage({ guide }: { guide: Guide }) {
  const { user } = useAuth()

  return (
    <div lang="ko">
      <Page eyebrow="차계부 안내" title={guide.title} description={guide.description}>
        <article className="flex max-w-3xl flex-col gap-14">
          {guide.tool === 'intervals' && <IntervalTable />}
          {guide.tool === 'fuel' && <FuelCalculator />}

          {guide.sections.map(({ heading, paragraphs = [], items = [] }) => (
            <section key={heading} className="flex max-w-[65ch] flex-col gap-4">
              <h2 className="text-section text-strong">{heading}</h2>
              {items.length > 0 && (
                <ul className="flex list-disc flex-col gap-2 pl-5 text-body leading-relaxed text-foreground">
                  {items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
              {paragraphs.map((paragraph) => (
                <p key={paragraph} className="text-body leading-relaxed text-foreground">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}

          <section className="flex flex-col gap-5 border-t border-border pt-10">
            <h2 className="text-section text-strong">오도로그로 적으면 계산은 저절로 됩니다</h2>
            <p className="max-w-[65ch] text-body leading-relaxed text-muted-foreground">
              주행거리와 주유, 정비를 적으면 연비와 다음 교체 시점을 대신 계산해 주는 무료 차계부입니다. 설치 없이 웹에서 바로 씁니다.
            </p>
            <Button size="lg" className="w-fit" render={<Link to={user === null ? '/signup' : '/'} />}>
              {user === null ? '무료로 시작하기' : '내 차고로 가기'}
            </Button>
            <ul className="mt-4 flex flex-col gap-3 text-body">
              {GUIDES.filter(({ path }) => path !== guide.path).map(({ path, title }) => (
                <li key={path}>
                  <Link to={path} className="text-strong underline underline-offset-4 transition-opacity duration-200 ease-apple hover:opacity-70">
                    {title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </article>
      </Page>
    </div>
  )
}

function monthsText(months: number) {
  return months % 12 === 0 ? `${months / 12}년` : `${months}개월`
}

function IntervalTable() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-body tabular-nums">
        <caption className="sr-only">소모품별 교체 주기</caption>
        <thead className="text-caption text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="py-3 pr-4 font-medium">소모품</th>
            <th scope="col" className="py-3 pr-4 font-medium">주행거리</th>
            <th scope="col" className="py-3 font-medium">기간</th>
          </tr>
        </thead>
        <tbody>
          {INTERVALS.map(([type, km, months]) => (
            <tr key={type} className="border-b border-border">
              <th scope="row" className="py-3.5 pr-4 font-medium text-strong">
                {ko.serviceTypes[type as keyof typeof ko.serviceTypes]}
              </th>
              <td className="py-3.5 pr-4 text-foreground">{km === null ? '—' : `${km.toLocaleString('ko-KR')}km`}</td>
              <td className="py-3.5 text-foreground">{months === null ? '—' : monthsText(months)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
