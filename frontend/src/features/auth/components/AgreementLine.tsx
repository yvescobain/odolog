import { Link } from 'react-router'

import { useI18n } from '@/shared/i18n/I18nContext'

/** 약관 동의 문장. 어순이 언어마다 달라 두 링크를 자리표시자로 쪼갬 */
export function AgreementLine() {
  const { t } = useI18n()
  const [before, middle, after] = t.signUp.agreement('{terms}', '{privacy}').split(/\{terms\}|\{privacy\}/)

  const linkClass = 'text-strong underline-offset-4 hover:underline'

  return (
    <p className="text-caption leading-relaxed text-muted-foreground">
      {before}
      <Link to="/terms" className={linkClass}>
        {t.footer.terms}
      </Link>
      {middle}
      <Link to="/privacy" className={linkClass}>
        {t.footer.privacy}
      </Link>
      {after}
    </p>
  )
}
