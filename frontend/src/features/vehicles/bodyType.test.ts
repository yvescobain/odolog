import { describe, expect, it } from 'vitest'

import { bodyTypeOf, guessBodyType } from '@/features/vehicles/bodyType'
import { MODEL_NAMES } from '@/features/vehicles/bodyTypeModels'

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

  // 제조사 칸과 모델명 칸을 실제로 적는 모양대로
  it.each([
    ['COMPACT', [['피아트', '500'], ['Smart', 'fortwo'], ['ダイハツ', 'タント'], ['스즈키', '왜건R'], ['Toyota', 'Aygo X']]],
    ['HATCHBACK', [['푸조', '308'], ['Peugeot', '208'], ['标致', '308'], ['プジョー', '208'], ['Mazda', '3'], ['BMW', '118d'], ['BMW', 'M135i'], ['벤츠', 'A200'], ['벤츠', 'A클래스'], ['Audi', 'A3 스포트백'], ['볼보', 'V60 크로스컨트리'], ['미니', '쿠퍼 S'], ['르노', '메간'], ['Citroën', 'C3'], ['Renault', 'Mégane'], ['Audi', 'RS6 Avant'], ['比亚迪', '海豚']]],
    ['SEDAN', [['BMW', '320d'], ['BMW', '530i xDrive'], ['BMW', '740Li'], ['BMW', 'M5'], ['BMW', 'i4'], ['벤츠', 'E 300 4MATIC'], ['벤츠', 'C200'], ['벤츠', 'S500L'], ['벤츠', 'CLA 250'], ['벤츠', 'CLS 450'], ['아우디', 'A6 45 TDI'], ['렉서스', 'ES 300h'], ['렉서스', 'LS500h'], ['푸조', '508'], ['Mazda', '6'], ['재규어', 'XF'], ['롤스로이스', '고스트'], ['벤틀리', '플라잉 스퍼'], ['크라이슬러', '300C'], ['닷지', '차저'], ['캐딜락', 'CT5'], ['마세라티', '기블리'], ['Tesla', 'Model 3 Long Range'], ['테슬라', '모델S'], ['小米', 'SU7'], ['比亚迪', '汉 EV'], ['トヨタ', 'クラウン'], ['丰田', '凯美瑞'], ['마쯔다', '6'], ['Volvo', 'S90']]],
    ['COUPE', [['포르쉐', '911 카레라'], ['Porsche', '718 Cayman'], ['BMW', '430i'], ['BMW', 'M4'], ['BMW', 'M850i'], ['벤츠', 'SLK 200'], ['벤츠', 'CLE 200 쿠페'], ['벤츠', 'AMG GT'], ['페라리', '296 GTB'], ['페라리', '붕붕이'], ['람보르기니', '우라칸'], ['애스턴마틴', 'DB11'], ['맥라렌', '720S'], ['벤틀리', '컨티넨탈 GT'], ['롤스로이스', '레이스'], ['닛산', 'GT-R'], ['도요타', 'GR86'], ['도요타', '86'], ['마쓰다', 'MX-5'], ['닷지', '챌린저'], ['포드', '머스탱'], ['렉서스', 'LC500'], ['아우디', 'TT'], ['로터스', '에미라'], ['현대', '제네시스 쿠페'], ['제네시스', '쿠페']]],
    ['SUV', [['푸조', '3008'], ['Peugeot', '2008'], ['BMW', 'X5 xDrive40i'], ['BMW', 'iX3'], ['벤츠', 'GLC 300 4MATIC 쿠페'], ['벤츠', 'GLE 450'], ['벤츠', 'G63'], ['벤츠', 'G 클래스'], ['벤츠', 'EQS SUV'], ['아우디', 'Q8 e-tron'], ['포르쉐', '카이엔 쿠페'], ['랜드로버', '레인지 로버 이보크'], ['랜드로버', '디스커버리 스포츠'], ['지프', '그랜드 체로키'], ['렉서스', 'NX 350h'], ['렉서스', 'RX'], ['혼다', 'CR-V'], ['Mazda', 'CX-5'], ['포드', '머스탱 마하-E'], ['포드', '브롱코'], ['캐딜락', '에스컬레이드'], ['람보르기니', '우루스'], ['페라리', '푸로산게'], ['애스턴마틴', 'DBX707'], ['롤스로이스', '컬리넌'], ['미쓰비시', '이클립스 크로스'], ['BYD', 'ATTO 3'], ['BYD', '씨라이언 7'], ['볼보', 'EX30'], ['폴스타', '4'], ['피아트', '500X'], ['미니', '컨트리맨'], ['MINI', 'Cooper S Countryman'], ['미니', '쿠퍼 컨트리맨'], ['지프', '붕붕이'], ['理想', 'L9'], ['トヨタ', 'ヤリスクロス'], ['테슬라', '모델 Y 주니퍼'], ['도요타', '랜드 크루저']]],
    ['VAN', [['벤츠', '스프린터'], ['벤츠', 'V250d'], ['벤츠', 'V-Class'], ['폭스바겐', 'ID.Buzz'], ['시트로엥', '그랜드 C4 피카소'], ['혼다', '오딧세이'], ['렉서스', 'LM500h'], ['Chrysler', 'Town & Country'], ['포드', '트랜짓 커넥트'], ['Mazda', '5'], ['Buick', 'GL8'], ['익스플로러', '밴'], ['르노', '마스터 밴']]],
    ['PICKUP', [['포드', '레인저 와일드트랙'], ['Ford', 'F-150 Raptor'], ['Ram', '1500'], ['닷지', '램 1500'], ['지프', '글래디에이터'], ['Toyota', 'Hilux'], ['Rivian', 'R1T'], ['테슬라', '사이버트럭'], ['GMC', '시에라 드날리'], ['혼다', '릿지라인'], ['BYD', 'Shark 6']]],
    ['TRUCK', [['이스즈', '엘프'], ['볼보', 'FH 540'], ['스카니아', 'R500'], ['벤츠', '악트로스'], ['Tesla', 'Semi'], ['いすゞ', 'エルフ'], ['만트럭', '덤프']]],
  ] as const)('해외차 %s', (expected, cars) => {
    for (const [maker, name] of cars) expect(guessBodyType(name, maker), `${maker} ${name}`).toBe(expected)
  })

  it('모양을 말하는 낱말은 아는 이름이 없을 때만 — GV80 쿠페는 SUV, 모르는 차의 쿠페는 쿠페', () => {
    expect(guessBodyType('GV80 쿠페')).toBe('SUV')
    expect(guessBodyType('이름모를 쿠페')).toBe('COUPE')
    expect(guessBodyType('something wagon')).toBe('HATCHBACK')
  })

  it('숫자만으로는 짐작하지 않는다. 연식을 같이 적어도 푸조 2008 이 되지 않게', () => {
    expect(guessBodyType('2008')).toBeNull()
    expect(guessBodyType('308')).toBeNull()
    expect(guessBodyType('아반떼 2008', '현대')).toBe('SEDAN')
    expect(guessBodyType('3', '현대')).toBeNull()
  })

  it('제조사 이름만으로 종류가 정해지지 않는다', () => {
    expect(guessBodyType('붕붕이', '제네시스')).toBeNull()
    expect(guessBodyType('GV70', '제네시스')).toBe('SUV')
  })

  it('목록의 모든 이름이 자기 종류로 나온다 — 다른 줄의 이름이나 숫자 규칙에 가로채이지 않게', () => {
    const wrong: string[] = []
    for (const [bodyType, lines] of Object.entries(MODEL_NAMES)) {
      for (const name of lines.flatMap((line) => line.split(',')).map((entry) => entry.trim())) {
        const guess = guessBodyType(name)
        if (guess !== bodyType) wrong.push(`${name}: ${bodyType} 인데 ${guess}`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('같은 이름이 두 종류에 있지 않다. 있으면 어느 쪽인지 목록 순서가 정하게 됨', () => {
    const seen = new Map<string, string>()
    const doubled: string[] = []
    for (const [bodyType, lines] of Object.entries(MODEL_NAMES)) {
      for (const name of lines.flatMap((line) => line.split(','))) {
        const key = name.toLowerCase().replace(/[\s-]/g, '')
        expect(key, bodyType).not.toBe('')
        const other = seen.get(key)
        if (other !== undefined && other !== bodyType) doubled.push(`${key}: ${other}·${bodyType}`)
        seen.set(key, bodyType)
      }
    }
    expect(doubled).toEqual([])
    // 목록이 통째로 빠지는 실수를 잡음
    expect(seen.size).toBeGreaterThan(1500)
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
