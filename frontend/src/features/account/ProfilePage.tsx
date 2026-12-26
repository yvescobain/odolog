import { useAuth } from '@/features/auth/context/AuthContext'
import { EmailForm } from '@/features/account/components/EmailForm'
import { PasswordForm } from '@/features/account/components/PasswordForm'
import { ProfileForm } from '@/features/account/components/ProfileForm'
import { RegionForm } from '@/features/account/components/RegionForm'
import { ReminderCard } from '@/features/account/components/ReminderCard'
import { AppearanceCard } from '@/features/account/components/AppearanceCard'
import { CompanionForm } from '@/features/account/components/CompanionForm'
import { SocialSection } from '@/features/account/components/SocialSection'
import { socialOrder } from '@/features/auth/socialProvider'
import { InstallCard } from '@/features/account/components/InstallCard'
import { ExportCard } from '@/features/account/components/ExportCard'
import { PasswordNeeded, SetPasswordCard } from '@/features/account/components/SetPasswordCard'
import { WithdrawCard } from '@/features/account/components/WithdrawCard'
import { CustomServiceTypes } from '@/features/maintenance/components/CustomServiceTypes'
import { Page } from '@/shared/ui/layout/page'
import { Section } from '@/shared/ui/layout/section'
import { useI18n } from '@/shared/i18n/I18nContext'
import { useInstallState } from '@/shared/lib/hooks/useInstallState'

/** /me. 프로필(auth)과 계정 기록 전체(account)를 한 화면에. 백엔드도 account → user */
export function ProfilePage() {
  const { user } = useAuth()
  const { t, language } = useI18n()
  const install = useInstallState()

  // null 은 여기서 거르고 폼에는 확정된 user 전달
  if (user === null) {
    return null
  }

  // 외부 로그인으로만 가입했으면 비밀번호를 묻는 폼을 낼 수 없음. 먼저 정하는 길로
  const passwordSet = user.passwordSet !== false

  return (
    <Page eyebrow={t.eyebrows.account} title={t.profile.title}>
      <Section title={t.profile.account.title} description={t.profile.account.description}>
        <ProfileForm user={user} />
      </Section>

      <Section title={t.profile.email.title} description={t.profile.email.description}>
        {passwordSet ? <EmailForm /> : <PasswordNeeded />}
      </Section>

      {/* 계정 성격이라 화면 설정보다 앞 */}
      <Section title={t.profile.password.title} description={passwordSet ? t.profile.password.description : undefined}>
        {passwordSet ? <PasswordForm /> : <SetPasswordCard email={user.email} />}
      </Section>

      {/* 서버에 키가 있을 때만. 구역째 스스로 숨음 */}
      {socialOrder(language).map((provider) => (
        <SocialSection key={provider} provider={provider} passwordSet={passwordSet} />
      ))}

      {/* 저장하면 화면 언어·단위가 바로 바뀜 */}
      <Section title={t.profile.region.title} description={t.profile.region.description}>
        <RegionForm user={user} />
      </Section>

      {/* 지남·곧이 있는 주에만 월요일 아침에 한 통 */}
      <Section title={t.profile.reminder.title} description={t.profile.reminder.description}>
        <ReminderCard user={user} />
      </Section>

      {/* 헤더 토글과 같은 상태 공유. 여기서는 현재 설정 확인용 */}
      <Section title={t.profile.appearance.title} description={t.profile.appearance.description}>
        <AppearanceCard />
      </Section>

      {/* 계정에 저장. 앱에서도 같은 캐릭터 */}
      <Section title={t.profile.companion.title} description={t.profile.companion.description}>
        <CompanionForm user={user} />
      </Section>

      {/* 설치할 길이 있을 때만. 이미 홈 화면 앱이거나 설치할 수 없는 브라우저면 구역째 없음 */}
      {(install === 'prompt' || install === 'ios') && (
        <Section title={t.profile.install.title} description={t.profile.install.description}>
          <InstallCard state={install} />
        </Section>
      )}

      {/* 모든 차가 함께 쓰는 종류라 차량 화면이 아니라 계정에 */}
      <Section title={t.maintenance.custom.title} description={t.maintenance.custom.description}>
        <CustomServiceTypes />
      </Section>

      <Section title={t.profile.data.title} description={t.profile.data.description}>
        <ExportCard />
      </Section>

      {/* 되돌릴 수 없는 동작은 맨 아래 */}
      <Section title={t.profile.withdraw.title} description={t.profile.withdraw.description}>
        {passwordSet ? <WithdrawCard /> : <PasswordNeeded />}
      </Section>
    </Page>
  )
}
