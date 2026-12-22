import { niceMax } from '@/shared/lib/niceMax'

/** 길 위에 설 정비 하나. 거리는 전부 화면 단위(km·마일) */
export interface RoadService {
  key: string
  name: string
  /** 다음 정비까지 남은 거리. 지났으면 음수, 주행거리 기준이 없으면 null */
  remaining: number | null
  overdue: boolean
}

export interface RoadFlag<T extends RoadService> {
  /** 같은 자리에 선 정비들. 첫 것이 대표 */
  services: T[]
  x: number
  /** 깃대 높이의 층. 0 이 길에 가장 가까움 */
  lane: number
  maxWidth: number
}

/** 지나온 길이 차지하는 몫 */
const BEHIND = 0.22
/** 이보다 먼 정비까지 담으면 가까운 정비들이 한 점에 뭉침 */
const FAR = 40_000
const MIN_RANGE = 5_000

/** 1·2·5 × 10ⁿ. 다섯으로 나눈 작은 눈금도 떨어지는 수 */
function tickStep(value: number) {
  const magnitude = 10 ** Math.floor(Math.log10(value))
  return magnitude * ([1, 2, 5].find((step) => value / magnitude <= step) ?? 10)
}

/** 글자 폭 어림. 한글·한자는 글자 크기만큼, 라틴 문자·숫자는 그 0.6배 */
export function textWidth(text: string, size: number) {
  return [...text].reduce((sum, char) => sum + (char.codePointAt(0)! > 0x2e7f || /[ᄀ-ᇿ]/.test(char) ? size : size * 0.6), 0)
}

/**
 * 주행선의 배치. 가운데가 아니라 왼쪽 가까이에 지금, 오른쪽이 앞길
 * 지나온 길과 앞길은 같은 축척. 깃발의 간격이 곧 거리
 */
export function layoutRoad<T extends RoadService>(
  services: T[],
  odometer: number,
  width: number,
  labelWidth: (services: T[]) => number,
) {
  // 날짜로 지난 것은 주행거리가 남았어도 이미 할 때. 지금 자리에
  const placed = services
    .filter((service) => service.remaining !== null || service.overdue)
    .map((service) => ({
      service,
      at: service.overdue ? Math.min(service.remaining ?? 0, 0) : Math.max(service.remaining ?? 0, 0),
    }))
    .sort((a, b) => a.at - b.at)

  const groups: { at: number; services: T[] }[] = []
  for (const { service, at } of placed) {
    const last = groups.at(-1)
    if (last !== undefined && Math.round(last.at) === Math.round(at)) last.services.push(service)
    else groups.push({ at, services: [service] })
  }

  const limit = width < 480 ? 3 : 5
  const near = groups.filter((group) => group.at <= FAR)
  // 가까운 것이 하나도 없으면 가장 이른 하나라도
  // 지난 것이 많아도 앞길에 하나는 남김. 가장 오래 지난 것부터
  const late = near.filter((group) => group.at < 0).slice(0, limit - 1)
  const shown = near.length > 0 ? [...late, ...near.filter((group) => group.at >= 0)].slice(0, limit) : groups.slice(0, 1)
  const range = niceMax(Math.max(MIN_RANGE, shown.at(-1)?.at ?? 0))

  // 맨 끝 깃발의 글자 자리를 남긴 폭
  const plot = width - Math.min(150, width * 0.36)
  const now = plot * BEHIND
  const scale = (plot - now) / range
  const xOf = (distance: number) => now + distance * scale

  // 오른쪽부터 층을 정함. 내 글자 밑을 지나는 깃대가 있으면 그보다 한 층 위로
  const flags: RoadFlag<T>[] = []
  for (const group of shown.toReversed()) {
    // 축척 밖으로 오래 지난 것은 왼쪽 끝에
    const x = Math.max(xOf(group.at), 1)
    const maxWidth = width - x
    const end = x + Math.min(labelWidth(group.services), maxWidth)
    const crossed = flags.filter((flag) => flag.x < end + 8)
    const lane = crossed.length === 0 ? 0 : Math.max(...crossed.map((flag) => flag.lane)) + 1
    flags.unshift({ services: group.services, x, lane, maxWidth })
  }

  // 눈금은 실제 계기판 값. 큰 눈금 하나에 작은 눈금 다섯
  const major = tickStep(range / (width < 480 ? 2 : 4))
  const minor = major / 5
  const ticks: { value: number; x: number; major: boolean }[] = []
  for (let i = Math.max(0, Math.ceil((odometer - now / scale) / minor)); ; i++) {
    const value = i * minor
    const x = xOf(value - odometer)
    if (x > width) break
    ticks.push({ value, x, major: i % 5 === 0 })
  }

  return {
    now,
    /** 길이 시작하는 자리. 새 차는 0km 부터 */
    start: Math.max(0, xOf(-odometer)),
    range,
    flags,
    ticks,
    /** 길 위에 못 세운 수(너무 멀거나 날짜 기준만 있는 것) */
    rest: services.length - shown.reduce((sum, group) => sum + group.services.length, 0),
  }
}
