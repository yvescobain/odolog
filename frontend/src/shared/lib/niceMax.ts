/**
 * 축 최댓값을 1·2·3·4·5·6·8 × 10ⁿ 로 올림. 가운데 눈금(절반)도 떨어지는 수
 * 1·2·5 만 쓰면 20.7만이 50만이 되어 막대가 아래 40% 만 씀
 * 컴포넌트 파일과 분리. 핫 리로드 유지
 */
const STEPS = [1, 2, 3, 4, 5, 6, 8, 10]

export function niceMax(value: number) {
  if (value <= 0) return 1

  const magnitude = 10 ** Math.floor(Math.log10(value))
  const normalized = value / magnitude

  const step = STEPS.find((candidate) => normalized <= candidate) ?? 10

  return step * magnitude
}
