import { BODY_TYPES } from '@/features/vehicles/api/types'
import type { BodyType } from '@/features/vehicles/api/types'

/**
 * 모델명에 들어 있으면 그 종류로 보는 이름. 위에서부터 처음 맞는 것
 * 순서가 뜻을 가짐: 렉스턴 스포츠(픽업)는 렉스턴(SUV)보다, 제네시스 쿠페는 제네시스보다 먼저
 * 비교 전에 소문자로 바꾸고, 공백·하이픈을 지운 것과 띄어쓰기로 바꾼 것 둘 다 봄('CR-V' 와 'BMW X3'). 짧은 영문 이름은 앞뒤에 다른 글자가 붙으면 다른 차라 경계를 봄
 * 확실한 이름만 둠. 애매하면 비워 두고 사용자가 고름
 */
const MODELS: readonly (readonly [BodyType, RegExp])[] = [
  ['TRUCK', /포터|봉고(?!코치)|마이티|메가트럭|파비스|엑시언트|라보|트럭|porter|bongo/],
  ['PICKUP', /렉스턴스포츠|코란도스포츠|액티언스포츠|무쏘스포츠|무쏘ev|칸$|타스만|싼타크루즈|산타크루즈|콜로라도|시에라|실버라도|글래디에이터|사이버트럭|픽업|레인저|tasman|santacruz|colorado|silverado|gladiator|cybertruck|hilux|tacoma|tundra|pickup|f150|ranger(?!over)/],
  ['VAN', /카니발|스타리아|스타렉스|그레이스|카렌스|올란도|트라제|싼타모|로디우스|다마스|카스타|쏠라티|시에나|오딧세이|오디세이|알파드|스프린터|밴$|carnival|sedona|staria|starex|sienna|odyssey|alphard|vellfire|アルファード|ヴェルファイア|ハイエース|セレナ|ノア|ヴォクシー/],
  ['COUPE', /제네시스쿠페|투스카니|티뷰론|스쿠프|머스탱|카마로|콜벳|수프라|박스터|카이맨|genesiscoupe|tiburon|mustang|camaro|corvette|supra|boxster|cayman|miata|(?<![a-z\d])(?:911|718|gr?86|brz|mx5|z4|tt|m[24]|4[2-4]\d[di]|2[2-4]\d[di])(?!\d)/],
  ['SUV', /쏘렌토|소렌토|싼타페|산타페|투싼|투산|스포티지|팰리세이드|펠리세이드|코나(?!티)|셀토스|니로|모하비|베뉴|넥쏘|스토닉|베라크루즈|맥스크루즈|테라칸|갤로퍼|렉스턴|코란도|티볼리|토레스|액티언|카이런|무쏘|콜레오스|아르카나|캡처|필랑트|트랙스|트레일블레이저|이쿼녹스|트래버스|타호|캡티바|윈스톰|아이오닉[59]|카이엔|마칸|티구안|투아렉|투아레그|아테온슈팅|레인지로버|디펜더|디스커버리|이보크|벨라|랭글러|체로키|레니게이드|익스플로러|브롱코|파일럿|하이랜더|모델[xy]|지바겐|g클래스|sorento|santafe|tucson|sportage|palisade|kona|seltos|niro|venue|nexo|telluride|torres|tivoli|rexton|korando|ioniq[59]|cayenne|macan|tiguan|touareg|rangerover|defender|discovery|evoque|velar|wrangler|cherokee|renegade|explorer|bronco|highlander|pilot|forester|outback|equinox|tahoe|trailblazer|harrier|ハリアー|ライズ|ジムニー|suv|(?<![a-z])(?:rav4|crv|hrv|cx\d{1,2}|xc[469]0|ex[369]0|ex30|qm[356]|xm3|ev[3569]|gv[6789]0|x[1-7]|ix[1-3]?|q[2-8]|[nrul]x\d{3}h?|gl[abces]|model[xy]|atto3|id4)(?!\d)/],
  ['COMPACT', /모닝|레이(?!스|싱)|스파크|마티즈|캐스퍼|아토스|비스토|티코|트위지|morning|picanto|casper|matiz|nbox|tanto|wagonr|タント|ワゴンr|ムーヴ|スペーシア|アルト|(?<![a-z])(?:ray|spark|alto)(?![a-z])/],
  ['HATCHBACK', /골프|i[123]0|벨로스터|클리오|쏘울|프리우스|볼트ev|미니쿠퍼|미니$|폴로|피에스타|리프|돌핀|클릭$|1시리즈|a클래스|golf|veloster|clio|prius|yaris|minicooper|(?<![a-z])(?:soul|polo|fit|leaf|dolphin|mini)(?![a-z])|プリウス|ヤリス|アクア|フィット|ノート/],
  ['SEDAN', /아반떼|아반테|쏘나타|소나타|그랜저|그렌저|아슬란|에쿠스|엑센트|베르나|엘란트라|아이오닉6|제네시스|옵티마|로체|오피러스|스팅어|포르테|쎄라토|프라이드|말리부|크루즈|임팔라|아베오|라세티|젠트라|토스카|매그너스|알페온|체어맨|탈리스만|캠리|코롤라|어코드|시빅|제타|파사트|아테온|파나메라|타이칸|모델[3s]|[3578]시리즈|[ces]클래스|avante|elantra|sonata|grandeur|azera|accent|ioniq6|stinger|optima|forte|cerato|malibu|camry|corolla|accord|civic|altima|jetta|passat|arteon|panamera|taycan|maybach|カムリ|カローラ|クラウン|(?<![a-z])(?:k[35789]|g[789]0|eq900|ev4|sm[3567]|a[4678]|[357][1-5]\d[deix]*|[ces]\d{3}[de]?|es\d{3}h?|ls\d{3}h?|is\d{3}h?|s[69]0|model[3s]|seal)(?!\d)/],
]

/** 모델명으로 짐작한 종류. 모르면 null */
export function guessBodyType(modelName: string): BodyType | null {
  const words = modelName.normalize('NFKC').toLowerCase().split(/[\s\-_.·]+/)
  const names = [words.join(''), words.join(' ')]
  return MODELS.find(([, pattern]) => names.some((name) => pattern.test(name)))?.[0] ?? null
}

/** 이 화면이 모르는 값(새 서버의 새 종류)은 안 고른 것으로 */
export function isBodyType(value: string | null | undefined): value is BodyType {
  return BODY_TYPES.includes(value as BodyType)
}

/** 보여 줄 종류. 직접 고른 값이 먼저, 없으면 모델명으로. 둘 다 모르면 null(그림 없음) */
export function bodyTypeOf(chosen: string | null, modelName: string): BodyType | null {
  return isBodyType(chosen) ? chosen : guessBodyType(modelName)
}
