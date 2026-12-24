/**
 * 검색으로 들어온 사람이 읽는 글. 한국어뿐이라 사전(네 벌)이 아니라 여기. 화면 문구는 전부 사전에 두는 규칙의 예외
 * 주기는 앱의 기본값(백엔드 ServiceType)과 같아야 함(content.test.ts). 확인하지 않은 수치·제조사 이야기는 적지 않음
 */
export interface GuideSection {
  heading: string
  paragraphs?: string[]
  items?: string[]
}

export interface Guide {
  path: string
  /** 화면 제목 */
  title: string
  /** 검색 결과의 제목 */
  headTitle: string
  description: string
  /** 표·계산기를 앞에 둘지 */
  tool?: 'intervals' | 'fuel'
  sections: GuideSection[]
}

/** 종류, km 주기, 개월 주기. 없는 기준은 null */
export const INTERVALS: [type: string, km: number | null, months: number | null][] = [
  ['ENGINE_OIL', 5_000, 6],
  ['TRANSMISSION_FLUID', 60_000, 48],
  ['SPARK_PLUG', 80_000, 48],
  ['TIMING_BELT', 100_000, null],
  ['COOLANT', 40_000, 24],
  ['BRAKE_PAD', 20_000, 24],
  ['BRAKE_FLUID', 40_000, 24],
  ['TIRE', 50_000, 48],
  ['TIRE_ROTATION', 10_000, 6],
  ['WHEEL_ALIGNMENT', 20_000, 12],
  ['AIR_FILTER', 20_000, 12],
  ['CABIN_FILTER', 15_000, 12],
  ['BATTERY', 30_000, 36],
  ['WIPER', null, 12],
]

export const GUIDES: Guide[] = [
  {
    path: '/guide/car-log',
    title: '차계부 쓰는 법',
    headTitle: '차계부 쓰는 법 - 무엇을, 언제, 어떻게 적을까',
    description: '차계부에 적을 것과 적는 때, 타던 차로 시작하는 방법을 정리했습니다. 정비·주유·보험·세금을 한곳에 모으는 법.',
    sections: [
      {
        heading: '차계부가 무엇인가요',
        paragraphs: [
          '차계부는 차에 들어간 돈과 한 일을 적어 두는 기록입니다. 가계부와 다른 점은 주행거리를 함께 적는다는 것입니다.',
          '주행거리가 있으면 돈만 보이는 것이 아니라, 다음에 무엇을 언제 갈아야 하는지와 연비까지 알 수 있습니다.',
        ],
      },
      {
        heading: '무엇을 적나요',
        items: [
          '주유: 날짜, 주행거리, 넣은 양, 금액, 가득 채웠는지',
          '정비: 날짜, 그때 주행거리, 무엇을 갈았는지, 비용',
          '고정 비용: 보험료, 자동차세, 정기검사',
          '그 밖의 비용: 주차, 통행료, 세차, 용품',
        ],
        paragraphs: ['모두 적지 않아도 됩니다. 주유와 엔진오일만 꾸준히 적어도 연비와 다음 교체 시점이 나옵니다.'],
      },
      {
        heading: '언제 적으면 좋은가요',
        paragraphs: [
          '주유는 주유소에서 바로 적는 것이 가장 정확합니다. 계기판과 영수증이 눈앞에 있기 때문입니다.',
          '정비는 비용을 낸 직후에 적으세요. 영수증을 사진으로 남겨 두면 나중에 확인하기 쉽습니다.',
        ],
      },
      {
        heading: '이미 타던 차도 되나요',
        paragraphs: [
          '됩니다. 지금 계기판의 주행거리부터 적으면 됩니다. 지난 기록을 전부 찾을 필요는 없습니다.',
          '엔진오일이나 타이어처럼 기억나는 것만 "석 달 전쯤"으로 적어도 다음 시점을 어림할 수 있습니다.',
        ],
      },
      {
        heading: '공책, 엑셀, 앱 중 무엇이 좋은가요',
        items: [
          '공책: 바로 시작할 수 있지만 합계와 연비를 직접 계산해야 합니다',
          '엑셀: 계산식을 마음대로 만들 수 있지만 주유소에서 폰으로 적기는 불편합니다',
          '차계부 앱·웹: 적기만 하면 계산해 주지만 서비스가 끝날 때를 대비해 내보내기가 되는지 봐야 합니다',
        ],
        paragraphs: ['무엇을 쓰든 오래 적는 것이 가장 중요합니다. 적기 쉬운 것을 고르세요.'],
      },
    ],
  },
  {
    path: '/guide/maintenance-intervals',
    title: '자동차 소모품 교체 주기',
    headTitle: '자동차 소모품 교체 주기표 - 엔진오일·타이어·배터리',
    description: '엔진오일, 미션오일, 브레이크, 타이어, 배터리 등 14가지 소모품의 교체 주기를 주행거리와 기간으로 정리한 표입니다.',
    tool: 'intervals',
    sections: [
      {
        heading: '거리와 기간 중 먼저 오는 쪽',
        paragraphs: [
          '주기가 "5,000km 또는 6개월"이면 둘 중 먼저 오는 때가 교체할 때입니다. 많이 타는 차는 거리가, 적게 타는 차는 기간이 먼저 옵니다.',
          '적게 탄다고 미루면 안 되는 이유는 오일이나 고무가 달리지 않아도 시간이 지나면 상하기 때문입니다.',
        ],
      },
      {
        heading: '이 표를 볼 때 주의할 점',
        paragraphs: [
          '표는 오도로그가 기본으로 쓰는 값입니다. 차와 부품, 타는 습관에 따라 다르므로 내 차의 설명서와 정비사의 판단이 먼저입니다.',
          '예를 들어 엔진오일은 광유 기준으로 짧게 잡았습니다. 합성유를 쓰면 더 길게 잡는 경우가 많습니다.',
        ],
      },
      {
        heading: '마지막으로 언제 갈았는지 모른다면',
        paragraphs: ['정비 이력을 찾기 어려우면 다음 점검 때 상태를 확인받고, 그날의 주행거리부터 적기 시작하세요. 다음부터는 주기를 계산할 수 있습니다.'],
      },
    ],
  },
  {
    path: '/guide/fuel-economy',
    title: '연비 계산기',
    headTitle: '연비 계산기 - 주행거리와 주유량으로 내 차 연비 계산',
    description: '달린 거리와 넣은 기름의 양만 넣으면 연비(km/L)와 1km당 기름값이 나옵니다. 정확하게 재는 방법도 함께 설명합니다.',
    tool: 'fuel',
    sections: [
      {
        heading: '연비 계산하는 방법',
        items: [
          '기름을 가득 채우고 주행거리를 적습니다',
          '평소처럼 탑니다',
          '다시 가득 채우고 주행거리와 넣은 양을 적습니다',
          '두 주행거리의 차이를 두 번째에 넣은 양으로 나눕니다',
        ],
        paragraphs: ['예를 들어 500km를 달리고 40L를 넣어 다시 가득 찼다면 500 ÷ 40 = 12.5km/L입니다.'],
      },
      {
        heading: '왜 가득 채워야 하나요',
        paragraphs: [
          '두 번 모두 가득 채워야 그사이에 쓴 양이 두 번째에 넣은 양과 같아집니다. 덜 채우면 얼마를 썼는지 알 수 없습니다.',
          '중간에 조금씩 넣었다면 다음에 가득 채울 때까지 넣은 양을 모두 더해서 나누면 됩니다.',
        ],
      },
      {
        heading: '한 번 잰 값을 믿어도 되나요',
        paragraphs: ['한 번의 값은 길과 날씨, 에어컨에 따라 크게 달라집니다. 여러 번 재서 평균을 보고, 평소보다 갑자기 나빠졌는지를 살펴보는 것이 더 쓸모 있습니다.'],
      },
    ],
  },
]

export function findGuide(pathname: string): Guide | undefined {
  return GUIDES.find((guide) => guide.path === pathname)
}
