import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'

import App from '@/app/App'
import { CompanionLookProvider } from '@/app/CompanionLookProvider'
import { I18nProvider } from '@/app/I18nProvider'
import { isPrerendered, landingLanguage, settleLandingAddress } from '@/app/landingPaths'
import { AuthProvider } from '@/features/auth/context/AuthProvider'
import { ThemeProvider } from '@/shared/theme/ThemeProvider'
import { DialogProvider } from '@/shared/ui/dialog/DialogProvider'
import { loadMessages } from '@/shared/i18n/languages'
import { createQueryClient } from '@/shared/api/queryClient'
import { startInstallSupport } from '@/shared/lib/install'
import '@/index.css'

// 앱 수명 동안 하나. 계정이 바뀌면 AuthProvider 가 비움
const queryClient = createQueryClient()

// 홈 화면 설치 제안은 첫 화면보다 먼저 올 수 있어 그리기 전에. 서비스 워커는 빌드에서만
startInstallSupport(import.meta.env.PROD)

async function start() {
  // 미리 그린 화면으로 열렸으면 같은 화면을 바로 그릴 수 있을 때까지 기다렸다 이어받음. 먼저 그리면 본문이 사라졌다 나타남
  if (isPrerendered) {
    settleLandingAddress()
    const language = landingLanguage(window.location.pathname)
    if (language !== undefined) await loadMessages(language)
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {/* ThemeProvider 가 가장 바깥. 테마는 로그인·주소와 무관하게 앱 전체 */}
      <ThemeProvider>
        {/* AuthProvider 바깥. 로그인·로그아웃 때 캐시를 비워야 해서 */}
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <AuthProvider>
              {/* 계정 설정을 읽어야 해서 AuthProvider 안쪽 */}
              <I18nProvider>
                {/* 확인·알림 창. 버튼 글자가 화면 언어를 따라야 해서 I18nProvider 안쪽 */}
                <DialogProvider>
                  <CompanionLookProvider>
                    <App />
                  </CompanionLookProvider>
                </DialogProvider>
              </I18nProvider>
            </AuthProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </ThemeProvider>
    </StrictMode>,
  )
}

void start()
