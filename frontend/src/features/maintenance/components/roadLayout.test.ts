import { describe, expect, it } from 'vitest'

import ios from '../../../../../ios/OdoLog/Features/Maintenance/RoadLayout.swift?raw'
import web from '@/features/maintenance/components/roadLayout.ts?raw'
import { layoutRoad } from '@/features/maintenance/components/roadLayout'
import type { RoadService } from '@/features/maintenance/components/roadLayout'

const service = (key: string, remaining: number | null, overdue = false): RoadService => ({ key, name: key, remaining, overdue })
const layout = (services: RoadService[], odometer = 50_000, width = 1000, label = 100) =>
  layoutRoad(services, odometer, width, () => label)

describe('주행선 배치', () => {
  it('지난 것은 지금보다 왼쪽, 남은 것은 거리에 비례해 오른쪽', () => {
    const { now, flags } = layout([service('b', 8000), service('a', 4000), service('late', -1000, true)])
    expect(flags.map((flag) => flag.services[0].key)).toEqual(['late', 'a', 'b'])
    expect(flags[0].x).toBeLessThan(now)
    expect(flags[2].x - now).toBeCloseTo(2 * (flags[1].x - now))
  })

  it('날짜로 지났으면 주행거리가 남았어도, 기준이 없어도 지금 자리', () => {
    const { now, flags } = layout([service('a', 3000, true), service('b', null, true)])
    expect(flags).toHaveLength(1)
    expect(flags[0].x).toBe(now)
    expect(flags[0].services).toHaveLength(2)
  })

  it('못 세운 것은 수로 밝힘 — 날짜 기준만, 너무 먼 것, 자리가 모자란 것', () => {
    expect(layout([service('a', 1000), service('date', null), service('far', 90_000)]).rest).toBe(2)
    const many = [1, 2, 3, 4, 5, 6].map((n) => service(String(n), n * 1000))
    expect(layout(many).rest).toBe(1)
    expect(layout(many, 50_000, 335).rest).toBe(3)
  })

  it('지난 것이 자리를 다 채워도 앞길에 하나는 남김', () => {
    const late = [1, 2, 3, 4, 5, 6].map((n) => service(`late${n}`, -n * 100, true))
    const { flags } = layout([...late, service('next', 2000)])
    expect(flags).toHaveLength(5)
    expect(flags.at(-1)?.services[0].key).toBe('next')
  })

  it('먼 것뿐이면 가장 이른 하나는 세움', () => {
    const { flags, range, rest } = layout([service('a', 60_000), service('b', 90_000)])
    expect(flags.map((flag) => flag.services[0].key)).toEqual(['a'])
    expect(range).toBe(60_000)
    expect(rest).toBe(1)
  })

  it.each([335, 700, 1200])('폭 %i 에서 글자가 다른 깃대·글자와 겹치지 않고 화면을 넘지 않음', (width) => {
    const { flags } = layout([200, 500, 900, 5000, 5200].map((n) => service(String(n), n)), 50_000, width)
    for (const flag of flags) {
      const end = flag.x + Math.min(100, flag.maxWidth)
      expect(end).toBeLessThanOrEqual(width)
      for (const other of flags) {
        if (other.x > flag.x && other.x < end) expect(other.lane).toBeLessThan(flag.lane)
      }
    }
  })

  it('iOS 사본과 상수가 같음', () => {
    for (const [name, swift] of [['BEHIND', 'behind'], ['FAR', 'far'], ['MIN_RANGE', 'minRange']]) {
      const value = (source: string, pattern: string) => Number(new RegExp(pattern).exec(source)?.[1].replaceAll('_', ''))
      expect(value(ios, `let ${swift} = ([\\d_.]+)`), name).toBe(value(web, `const ${name} = ([\\d_.]+)`))
    }
  })

  it('새 차의 길은 0 에서 시작하고 음수 눈금이 없음', () => {
    const { start, now, ticks } = layout([], 0)
    expect(start).toBe(now)
    expect(ticks[0].value).toBe(0)
  })
})
