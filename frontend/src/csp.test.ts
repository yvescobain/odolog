import { describe, expect, it } from 'vitest'

// 배포 nginx 의 CSP 가 허용하는 인라인 스크립트 해시. index.html 의 테마 스크립트를 고치면 여기서 어긋남
// ?raw 로 읽음. node:fs 는 tsconfig 변경 필요
import html from '../index.html?raw'
import headers from '../../deploy/nginx/odolog-headers.conf?raw'

async function sha256Base64(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
}

describe('배포 CSP', () => {
  it('index.html 의 인라인 스크립트 해시가 nginx 헤더의 script-src 에 있다', async () => {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1])
    expect(inline.length).toBeGreaterThan(0)
    for (const body of inline) {
      expect(headers).toContain(`'sha256-${await sha256Base64(body)}'`)
    }
  })

  it('스크립트·외부 연결을 넓히는 값이 없다', () => {
    const csp = headers.match(/Content-Security-Policy "([^"]+)"/)?.[1] ?? ''
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toMatch(/'unsafe-inline'|'unsafe-eval'|\*/)
  })
})
