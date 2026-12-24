import { Link } from 'react-router'

import { useI18n } from '@/shared/i18n/I18nContext'
import { Button } from '@/shared/ui/base/button'
import { Page } from '@/shared/ui/layout/page'

/** 없는 주소. 상태 코드 404 는 nginx 가 줌 */
export function NotFoundPage() {
  const { t } = useI18n()
  return (
    <Page eyebrow="404" title={t.notFound.title} description={t.notFound.body}>
      <Button size="lg" className="w-fit" render={<Link to="/" />}>
        {t.notFound.home}
      </Button>
    </Page>
  )
}
