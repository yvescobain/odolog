import { BODY_TYPES } from '@/features/vehicles/api/types'
import { normalize } from '@/features/vehicles/bodyType'
import { MAKER_ALIASES, MAKERS, MODEL_CODES, MODEL_NAMES, SHAPE_WORDS } from '@/features/vehicles/bodyTypeModels'
import { FRAGMENT_SHADER } from '@/features/vehicles/components/car/carShader'
import { CAR_SHAPES } from '@/features/vehicles/components/car/carShapes'

const each = <T>(pick: (bodyType: (typeof BODY_TYPES)[number]) => T) =>
  Object.fromEntries(BODY_TYPES.map((bodyType) => [bodyType, pick(bodyType)]))

const words = (lines: readonly string[]) => lines.flatMap((line) => line.split(',')).map(normalize)

/**
 * iOS 앱이 쓰는 차 그림의 값(ios/OdoLog/Resources/car.json). 치수·이름 목록·빛 계산을 두 벌로 적지 않으려고 여기서 뽑음
 * 파일은 node tools/ios-car.mjs 가 쓰고, iosCar.test.ts 가 낡지 않았는지 봄. 웹 화면은 이 파일을 쓰지 않음
 */
export function iosCar() {
  return {
    shapes: CAR_SHAPES,
    // 정리한 꼴로. 앱이 켤 때마다 3천 개를 정리하지 않게
    names: each((bodyType) => words(MODEL_NAMES[bodyType])),
    shapeWords: each((bodyType) => words(SHAPE_WORDS[bodyType])),
    makers: each((bodyType) => words(MAKERS[bodyType])),
    aliases: MAKER_ALIASES.map((pair) => pair.map(normalize)),
    codes: each((bodyType) => MODEL_CODES[bodyType].map((code) => code.source)),
    shader: metalBody(FRAGMENT_SHADER),
  }
}

/**
 * GLSL 의 함수들을 Metal 구조체의 안쪽으로. 두 언어가 거의 같아 다른 곳만 바꿈
 * vec3 같은 이름과 uniform 은 앱의 CarRenderer 가 구조체 앞에 붙임
 */
function metalBody(glsl: string): string {
  return glsl
    .split('\n')
    .filter((line) => !/^(?:#version|precision|in |uniform )/.test(line))
    .join('\n')
    .replace('void main()', 'void shade()')
    .replaceAll('atan(', 'atan2(')
    .replaceAll('discard;', '{discard_fragment();return;}')
}
