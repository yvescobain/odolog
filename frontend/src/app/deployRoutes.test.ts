import { describe, expect, it } from 'vitest'

// 배포 nginx 가 아는 화면 주소와 앱의 라우트. 어긋나면 있는 화면이 404 가 됨. ?raw 로 읽음(csp.test.ts 와 같음)
import nginx from '../../../deploy/nginx/odolog.conf?raw'
import app from './App.tsx?raw'
import { INDEXED_PATHS } from '@/app/usePageHead'

const locations = [...nginx.matchAll(/location (=|~) (\S+) \{/g)].map(([, kind, pattern]) => ({
  matches: (path: string) => (kind === '=' ? path === pattern : new RegExp(pattern).test(path)),
  body: nginx.slice(nginx.indexOf(`location ${kind} ${pattern} {`)),
}))
const servedBy = (path: string) => locations.find(({ matches }) => matches(path))?.body.match(/try_files (\S+)/)?.[1]

describe('배포 nginx 의 화면 주소', () => {
  const routes = [...app.matchAll(/<Route path="([^"*]+)"/g)].map((match) => match[1].replace(':vehicleId', 'k3Xq9mTa2LpZ'))

  it('앱의 라우트마다 nginx 가 화면을 준다', () => {
    expect(routes.length).toBeGreaterThan(10)
    for (const path of routes) {
      expect(servedBy(path), path).toBe(INDEXED_PATHS.includes(path) ? '/$1.html' : '/app.html')
    }
  })

  it('미리 그린 화면은 그 파일로, 없는 주소는 아무 규칙에도 안 걸린다', () => {
    expect(servedBy('/')).toBe('$odolog_home')
    for (const path of INDEXED_PATHS.filter((path) => path !== '/')) expect(servedBy(path)).toBe('/$1.html')
    for (const path of ['/nope', '/vehicles/a/b', '/english']) expect(servedBy(path)).toBeUndefined()
  })
})
