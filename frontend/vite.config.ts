import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv, minifySync } from 'vite'
import type { Plugin } from 'vite'
// vitest 설정도 여기에. '@' 별칭 중복 방지
import { defineConfig } from 'vitest/config'

/**
 * 빌드한 index.html 에 CSP meta. 화면 파일을 내주는 쪽(정적 호스팅)이 헤더를 못 붙여도 걸리게
 * 인라인 테마 스크립트는 해시로만 허용. 개발 서버는 HMR 인라인 스크립트가 있어 빌드에만
 * frame-ancestors 는 meta 에서 무시되고 콘솔 오류를 내므로 넣지 않음(API 의 X-Frame-Options 가 맡음)
 */
function contentSecurityPolicy(apiBaseUrl: string): Plugin {
  return {
    name: 'odolog-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        (match) => `'sha256-${createHash('sha256').update(match[1]).digest('base64')}'`,
      )
      // API 가 다른 출처면 그 출처만 더함. 비어 있으면 같은 출처
      const api = apiBaseUrl ? ` ${new URL(apiBaseUrl).origin}` : ''
      const policy = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(' ')}`,
        // 라이브러리가 넣는 style 요소·속성
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self'",
        `connect-src 'self'${api}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
      )
    },
  }
}

/**
 * 빌드한 sw.js 의 캐시 이름에 빌드 표시. 화면 파일이 바뀌면 워커 내용도 바뀌어 브라우저가 새 워커를 깔고 옛 캐시를 지움
 * 표시는 만든 파일 이름(내용 해시 포함)의 해시라 같은 코드면 같은 값
 */
function serviceWorkerBuildStamp(): Plugin {
  let outDir = 'dist'
  return {
    name: 'odolog-sw-stamp',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    writeBundle(_options, bundle) {
      const stamp = createHash('sha256').update(Object.keys(bundle).sort().join('\n')).digest('hex').slice(0, 12)
      const file = resolve(outDir, 'sw.js')
      writeFileSync(file, readFileSync(file, 'utf8').replace('__ODOLOG_BUILD__', stamp))
    },
  }
}

/**
 * 배포본에서 주석 제거. JS·CSS 는 빌드가 이미 압축하지만 index.html 과 public/ 은 원본 그대로 복사됨
 * 인라인 스크립트는 건드리지 않음. nginx 의 CSP 해시가 원본 기준이라(csp.test.ts)
 */
function stripShippedComments(): Plugin {
  let outDir = 'dist'
  const HTML_COMMENT = /\s*<!--[\s\S]*?-->/g
  return {
    name: 'odolog-strip-comments',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    transformIndexHtml: { order: 'post', handler: (html) => html.replace(HTML_COMMENT, '') },
    writeBundle() {
      const rewrite = (name: string, change: (text: string) => string) => {
        const file = resolve(outDir, name)
        writeFileSync(file, change(readFileSync(file, 'utf8')))
      }
      rewrite('favicon.svg', (text) => text.replace(HTML_COMMENT, ''))
      rewrite('robots.txt', (text) => text.replace(/^#.*\n/gm, ''))
      rewrite('sw.js', (text) => {
        const { code, errors } = minifySync('sw.js', text)
        // 빈 워커가 조용히 배포되지 않게
        if (errors.length > 0 || code === '') throw new Error('sw.js 압축 실패')
        return code
      })
    },
  }
}

/**
 * 캐릭터 라이브러리가 화면 주사율대로 그리는 것을 초당 60번까지로. 큰 캐릭터가 GPU 를 계속 씀
 * 라이브러리에 설정이 없어 모듈 안의 requestAnimationFrame 이름만 우리 것으로 가림
 */
function limitCompanionFrames(): Plugin {
  return {
    name: 'odolog-companion-frames',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\\/]bot-avatars[\\/]dist[\\/]index\.es\.js/.test(id)) return null
      // 새 판에서 그리는 방식이 바뀌면 조용히 안 듣는 대신 빌드가 멈추게
      if (!code.includes('requestAnimationFrame(')) throw new Error('bot-avatars: requestAnimationFrame 을 찾지 못함')
      return {
        code: `import { limitedRequestFrame as requestAnimationFrame, limitedCancelFrame as cancelAnimationFrame } from '@/shared/lib/frameLimit';\n${code}`,
        map: null,
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy(loadEnv(mode, process.cwd(), 'VITE_').VITE_API_BASE_URL ?? ''),
    serviceWorkerBuildStamp(),
    limitCompanionFrames(),
    stripShippedComments(),
  ],
  // 시험만 저장소 루트까지. ios/·deploy/ 원문을 읽는 시험이 변환 캐시가 있을 때 거부되지 않게
  server: process.env.VITEST ? { fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] } } : {},
  // 미리 묶으면 limitCompanionFrames 를 거치지 않음
  optimizeDeps: { exclude: ['bot-avatars'] },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              // 모든 화면이 쓰고 배포마다 거의 안 바뀌는 바탕. 따로 두면 배포 뒤에도 브라우저 캐시에서 그대로 씀
              // node_modules 전체로 잡지 않는 이유는 지연 조각만 쓰는 라이브러리(메뉴 위치 계산 등)까지 첫 화면에 끌려오기 때문
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|@tanstack[\\/][^\\/]+)[\\/]/,
            },
          ],
        },
      },
    },
  },
  // npm run preview 용 /api 프록시
  preview: {
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  test: {
    // requestAnimationFrame·matchMedia 가 필요해 jsdom
    environment: 'jsdom',
    // 기본은 CSS 를 빈 문자열로 바꿈. 토큰 값을 읽는 시험(paint.test)을 위해 index.css 만 원문으로
    css: { include: [/index\.css/] },
    // 테스트는 대상 파일 옆
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
