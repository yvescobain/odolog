import { describe, expect, it } from 'vitest'

import { bodyTypeOf, guessBodyType } from '@/features/vehicles/bodyType'

describe('모델명으로 차 종류 짐작', () => {
  it.each([
    ['COMPACT', ['모닝', '레이', '더 뉴 레이 EV', '스파크', '캐스퍼 일렉트릭', 'Ray', 'N-BOX']],
    ['HATCHBACK', ['i30', '골프 8세대', '프리우스', 'Golf GTI', '쏘울', 'MINI', '1시리즈']],
    ['SEDAN', ['아반떼', '아반떼 N', '쏘나타 디 엣지', '그랜저 하이브리드', '제네시스 G80', 'G80', 'K5', 'k8 하이브리드', '아이오닉 6', '520d', '3시리즈', 'E클래스', 'E300', '모델 3', 'Model S', 'ES300h', 'EV4', 'Camry', 'Kia K5']],
    ['COUPE', ['제네시스 쿠페', '머스탱', '911', 'Z4', '포르쉐 718 박스터', '430i', 'GR86', 'MX-5']],
    ['SUV', ['쏘렌토', '싼타페 하이브리드', '팰리세이드', '코나 일렉트릭', 'GV80 쿠페', 'GV70', 'EV6', 'EV9', '아이오닉 5', '모델 Y', 'X3', 'QM6', '레인지로버 스포츠', 'Range Rover', 'RAV4', 'CR-V', 'NX350h', '렉스턴', 'GLC', '그랑 콜레오스', 'BMW X3', '벤츠 GLE 450']],
    ['VAN', ['카니발', '스타리아 라운지', '그랜드 스타렉스', '시에나', 'アルファード']],
    ['PICKUP', ['렉스턴 스포츠', '렉스턴 스포츠 칸', '타스만', '콜로라도', '레인저 랩터', 'F-150', 'Ford Ranger', '무쏘 EV']],
    ['TRUCK', ['포터2', '봉고3', 'Porter II']],
  ] as const)('%s', (expected, names) => {
    for (const name of names) expect(guessBodyType(name), name).toBe(expected)
  })

  it('모르거나 애매한 이름은 짐작하지 않는다', () => {
    for (const name of ['', '  ', '내 차', '붕붕이', 'X', '스타', 'K', '123가4567']) expect(guessBodyType(name), name).toBeNull()
  })

  it('띄어쓰기·하이픈·대소문자·전각 글자가 달라도 같다', () => {
    for (const name of ['EV6', 'ev 6', 'EV-6', 'ＥＶ６']) expect(guessBodyType(name)).toBe('SUV')
  })

  it('직접 고른 값이 짐작보다 먼저고, 모르는 값은 안 고른 것과 같다', () => {
    expect(bodyTypeOf('VAN', '아반떼')).toBe('VAN')
    expect(bodyTypeOf(null, '아반떼')).toBe('SEDAN')
    expect(bodyTypeOf('SPACESHIP', '아반떼')).toBe('SEDAN')
    expect(bodyTypeOf(null, '붕붕이')).toBeNull()
  })
})
