import { BODY_TYPES } from '@/features/vehicles/api/types'
import type { BodyType } from '@/features/vehicles/api/types'
import { MAKER_ALIASES, MAKERS, MODEL_CODES, MODEL_NAMES, SHAPE_WORDS } from '@/features/vehicles/bodyTypeModels'

interface Name {
  bodyType: BodyType
  pattern: RegExp
  /** 띄어쓰기를 뺀 이름. 여럿이 맞으면 긴 이름이 이김 */
  joined: string
}

/** 소문자, 전각 → 반각, 악센트 제거, 하이픈·점은 띄어쓰기, 글자 종류가 바뀌는 자리(k5하이브리드)도 띄움 */
export function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    // 라틴 문자의 악센트만. 한글 자모와 일본어 탁점은 다음 줄에서 다시 합쳐짐
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}ー]+/gu, ' ')
    .replace(/([a-z\d])(?=[^a-z\d ])|([^a-z\d ])(?=[a-z\d])/g, '$1$2 ')
    .trim()
}

/**
 * 영문·숫자로 시작하거나 끝나면 거기서 낱말이 끊겨야 함(x3 이 x30 에 맞지 않게). 한글·한자는 붙여 쓰므로 안 봄
 * 영문과 숫자 사이는 띄어도 맞음(ev6 = EV 6)
 */
function toPattern(name: string): RegExp {
  const body = name
    .replace(/([a-z])(?=\d)|(\d)(?=[a-z])/g, '$1$2 ')
    .split(' ')
    .join(' ?')
  const start = /^[a-z\d]/.test(name) ? '(?<![a-z\\d])' : ''
  const end = /[a-z\d]$/.test(name) ? '(?![a-z\\d])' : ''
  return new RegExp(start + body + end, 'g')
}

/** 긴 이름부터. 처음 맞는 것이 곧 가장 긴 것 */
function compile(source: Record<BodyType, readonly string[]>): Name[] {
  return BODY_TYPES.flatMap((bodyType) =>
    source[bodyType]
      .flatMap((line) => line.split(','))
      .map(normalize)
      .map((name) => ({ bodyType, pattern: toPattern(name), joined: name.replaceAll(' ', '') })),
  ).sort((a, b) => b.joined.length - a.joined.length)
}

// 처음 물을 때 한 번만 만듦
let names: Name[] | null = null
let shapes: Name[] | null = null
let makers: Name[] | null = null

/** 맞는 이름 중 가장 긴 것. from 뒤까지 걸친 것만(제조사 이름만 맞은 것은 뺌) */
function longest(list: Name[], text: string, from: number): Name | null {
  // 이름이 3천 개라 글자가 들어 있는지부터 싸게 거르고, 낱말 경계는 남은 몇 개만 봄
  const joined = text.replaceAll(' ', '')
  return (
    list.find(
      (name) =>
        joined.includes(name.joined) &&
        [...text.matchAll(name.pattern)].some((match) => match.index + match[0].length > from),
    ) ?? null
  )
}

/** 520d·E 300 처럼 숫자가 붙는 이름. 이웃한 두 낱말을 붙인 것까지 봄 */
function byCode(text: string): BodyType | null {
  const words = text.split(' ')
  const candidates = words.flatMap((word, i) => (i + 1 < words.length ? [word, word + words[i + 1]] : [word]))
  return BODY_TYPES.find((bodyType) => MODEL_CODES[bodyType].some((code) => candidates.some((word) => code.test(word)))) ?? null
}

/** 제조사와 이은 이름. 회사 이름은 나라마다 달라 목록의 표기로 바꾼 것도 봄 */
function withMaker(list: Name[], maker: string, model: string): BodyType | null {
  const alias = MAKER_ALIASES.reduce((text, [from, to]) => text.replace(from, to), maker)
  for (const name of new Set([maker, alias])) {
    const found = name === '' ? null : longest(list, `${name} ${model}`, name.length)
    if (found !== null) return found.bodyType
  }
  return null
}

/**
 * 적은 이름으로 짐작한 종류. 모르면 null
 * 모델명 안의 이름 → 숫자가 붙는 이름 → 제조사와 이은 이름(푸조 + 308) → 모양을 말하는 낱말(쿠페) → 한 종류만 만드는 회사(페라리) 순
 */
export function guessBodyType(modelName: string, manufacturer = ''): BodyType | null {
  const model = normalize(modelName)
  if (model === '') return null
  names ??= compile(MODEL_NAMES)
  shapes ??= compile(SHAPE_WORDS)
  makers ??= compile(MAKERS)

  const maker = normalize(manufacturer)
  // 한글·한자는 '레인지 로버' 처럼 아무 데서나 띄어 써서 붙인 꼴도 봄. 영문은 붙이면 낱말 경계가 사라져 안 봄
  const joined = /[a-z\d]/.test(model) ? null : model.replaceAll(' ', '')
  return (
    (longest(names, model, 0) ?? (joined === null ? null : longest(names, joined, 0)))?.bodyType ??
    byCode(model) ??
    withMaker(names, maker, model) ??
    longest(shapes, model, 0)?.bodyType ??
    longest(makers, `${maker} ${model}`, 0)?.bodyType ??
    null
  )
}

/** 이 화면이 모르는 값(새 서버의 새 종류)은 안 고른 것으로 */
export function isBodyType(value: string | null | undefined): value is BodyType {
  return BODY_TYPES.includes(value as BodyType)
}

/** 보여 줄 종류. 직접 고른 값이 먼저, 없으면 이름으로. 둘 다 모르면 null(그림 없음) */
export function bodyTypeOf(chosen: string | null, modelName: string, manufacturer = ''): BodyType | null {
  return isBodyType(chosen) ? chosen : guessBodyType(modelName, manufacturer)
}
