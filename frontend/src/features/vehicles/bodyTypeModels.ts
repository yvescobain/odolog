import type { BodyType } from '@/features/vehicles/api/types'

/**
 * 차 이름 목록. 이름만 쉼표로 적으면 됨(대소문자·하이픈·악센트 무관)
 * 떼어 쓰기도 하는 자리는 띄어 적음('cr v' 는 CR-V·CRV·CR V 에 모두 맞음)
 * 숫자뿐이거나 흔한 낱말인 이름은 제조사를 붙여 적음('푸조 308'). 제조사 칸과 이어서 맞춰 봄
 * 여러 이름이 맞으면 가장 긴 것. 그래서 순서는 상관없음('렉스턴 스포츠' 가 '렉스턴' 을 이김)
 * 여덟 종류에 없는 모양은 가까운 것으로: 왜건 → 해치백, 오픈카 → 쿠페, 미니밴·승합 → 승합차
 */
export const MODEL_NAMES: Record<BodyType, readonly string[]> = {
  COMPACT: [
    // 국산
    '모닝, 레이, 스파크, 마티즈, 캐스퍼, 아토스, 비스토, 티코, 트위지, morning, picanto, casper, inster, matiz, spark, atos, ray, twizy',
    // 유럽
    '피아트 500, 친퀘첸토, 피아트 판다, 스마트 포투, 스마트 포포, 포투, 트윙고, 폭스바겐 업, 르노 5, 스프링 일렉트릭, 시트로엥 c1, 시트로엥 아미, 푸조 107, 푸조 108, 도요타 아이고',
    'fiat 500, abarth 500, abarth 595, abarth 695, cinquecento, fiat panda, topolino, smart fortwo, smart forfour, fortwo, forfour, twingo, volkswagen up, vw up, e up, citigo, seat mii, dacia spring, citroen c1, citroen ami, peugeot 106, peugeot 107, peugeot 108, aygo, opel karl, opel adam, vauxhall adam, ford ka',
    // 일본
    'n box, n wgn, n one, n van, tanto, move, mira, taft, copen, cast, wagon r, alto, spacia, hustler, lapin, every wagon, dayz, roox, sakura, ek wagon, ek cross, ek space, delica mini, minicab, i miev, pixis, passo, iq, toyota iq',
    '타프트, 탄토, 코펜, 허슬러, 왜건 r, 스페시아, 엔박스, 사쿠라',
    'タント, ムーヴ, ミラ, タフト, コペン, ワゴン r, アルト, スペーシア, ハスラー, ラパン, デイズ, ルークス, サクラ, デリカミニ, パッソ, エヌボックス',
    // 중국·인도
    'seagull, 海鸥, wuling mini, hongguang mini, 宏光 mini, 五菱 缤果, 奔奔, qq 冰淇淋, 熊猫 mini, 奇瑞 小蚂蚁, tata nano, tiago, kwid, celerio, hyundai i10, grand i10',
  ],
  HATCHBACK: [
    // 국산
    '벨로스터, 쏘울, 볼트 ev, 볼트 euv, 클릭, 라비타, 아벨라, 젠트라 x, 칼로스, 아이오닉 하이브리드, 아이오닉 일렉트릭, 프라이드 해치백, i20, i30, i40, veloster, soul, bolt ev, bolt euv, getz, hyundai i20, kia ceed, ceed, proceed, xceed, kia rio, venga',
    // 폭스바겐·아우디·세아트·스코다
    '골프, 폴로, 폭스바겐 비틀, 더 비틀, 뉴 비틀, id 3, golf, polo, scirocco, beetle, new beetle, golf variant, golf r, golf gti, passat variant, passat alltrack, golf alltrack, 시로코, audi a1, audi a2, audi a3, audi s3, audi rs3, a1, a3, s1, s3, rs3, avant, 아반트, 올로드, allroad, a4 avant, a6 avant, rs4 avant, rs6, rs4, rs6 avant, seat ibiza, ibiza, seat leon, cupra leon, cupra born, fabia, octavia, superb combi, scala, 이비자, 레온, 옥타비아, 파비아',
    // BMW·미니·벤츠·볼보
    '1시리즈, 2시리즈 액티브투어러, 액티브투어러, 3시리즈 투어링, 5시리즈 투어링, bmw i3, i3, 미니, 미니 해치, 쿠퍼, cooper, 클럽맨, 1 series, active tourer, 3 series touring, 5 series touring, mini, mini hatch, mini one, clubman, a클래스, b클래스, a class, b class, 1系, a级, b级, v40, v50, v60, v70, v90, volvo c30, c30, 크로스컨트리, cross country',
    // 프랑스·이탈리아·영국·기타 유럽
    '클리오, 메간, 조에, 푸조 206, 푸조 207, 푸조 208, 푸조 306, 푸조 307, 푸조 308, 시트로엥 c3, 시트로엥 c4, 시트로엥 ds3, ds 3, ds 4, clio, megane, zoe, laguna estate, peugeot 205, peugeot 206, peugeot 207, peugeot 208, peugeot 306, peugeot 307, peugeot 308, e 208, e 308, citroen c2, citroen c3, citroen c4, citroen saxo, citroen xsara, ds3, ds4, 푼토, 줄리에타, 미토, punto, grande punto, fiat tipo, fiat bravo, giulietta, mito, alfa 147, lancia delta, lancia ypsilon, opel corsa, corsa, astra, vauxhall astra, insignia sports tourer, saab 9 3, mg 4, mg4, mg 3, rover 25, polestar 2 wagon, dacia sandero, sandero, logan mcv',
    // 일본
    '프리우스, 프리우스 c, 야리스, 비츠, 아쿠아, 도요타 매트릭스, 피트, 재즈, 리프, 노트, 닛산 마이크라, 티이다, 큐브, 스위프트, 마쓰다 2, 마쓰다 3, 데미오, 임프레자, 렉서스 ct, prius, prius c, prius v, yaris, vitz, aqua, auris, corolla hatchback, corolla sport, corolla touring, corolla fielder, toyota matrix, starlet, gr corolla, gr yaris, fit, jazz, honda e, civic type r, civic hatchback, insight, leaf, nissan note, note e power, micra, nissan march, tiida, versa note, pulsar, nissan cube, cube, swift, baleno, ignis, splash, mazda 2, mazda 3, mazda2, mazda3, demio, axela, impreza, impreza sport, levorg, mirage, mitsubishi colt, colt, ct200h, lexus ct, daihatsu sirion, boon',
    'プリウス, ヤリス, ヴィッツ, アクア, カローラスポーツ, カローラツーリング, カローラフィールダー, フィット, リーフ, ノート, マーチ, ティーダ, キューブ, スイフト, デミオ, マツダ2, マツダ3, アクセラ, インプレッサ, レヴォーグ, ミラージュ, シャトル, オーラ',
    // 미국
    '포드 포커스, 피에스타, 포커스 해치백, focus, ford focus, fiesta, ford fiesta, c max, chevrolet sonic, aveo5, volt, 쉐보레 볼트, chevrolet volt, chevrolet cruze hatchback, pt cruiser, pt 크루저, dodge caliber, caliber, pontiac vibe, vibe, scion xb, scion xd, 닷지 캘리버',
    // 중국
    '돌핀, dolphin, byd dolphin, 海豚, 欧拉 好猫, 好猫, ora good cat, ora 03, funky cat, 高尔夫, 飞度, 致炫, 威驰 fs, 埃安 y, 几何 e, 名爵 4, 雅力士, 聆风, zeekr 001, 极氪 001, 极氪 x, avatr 12',
  ],
  SEDAN: [
    // 국산
    '아반떼, 아반테, 쏘나타, 소나타, 그랜저, 그렌저, 아슬란, 에쿠스, 다이너스티, 마르샤, 엑센트, 액센트, 베르나, 엘란트라, 엑셀, 아이오닉 6, 제네시스, g70, g80, g90, eq900, g330, g380, 옵티마, 로체, 오피러스, 스팅어, 포르테, 쎄라토, 프라이드, 리오, 세피아, 스펙트라, 크레도스, 포텐샤, 엔터프라이즈, 콩코드, 캐피탈, 말리부, 크루즈, 임팔라, 아베오, 라세티, 젠트라, 토스카, 매그너스, 레간자, 누비라, 라노스, 에스페로, 르망, 프린스, 알페온, 베리타스, 스테이츠맨, 체어맨, 탈리스만, sm3, sm5, sm6, sm7, k3, k4, k5, k7, k8, k9, k900, ev4',
    'avante, elantra, sonata, grandeur, azera, aslan, equus, accent, verna, solaris, ioniq 6, genesis, stinger, optima, forte, cerato, cadenza, quoris, amanti, magentis, spectra, malibu, cruze, impala, aveo, sm 3, sm 5, sm 6, sm 7',
    // 독일
    '3시리즈, 5시리즈, 7시리즈, 3 series, 5 series, 7 series, 3系, 5系, 7系, bmw i4, bmw i5, bmw i7, i4, i5, i7, m3, m5, 노이어클라쎄, c클래스, e클래스, s클래스, cla, cla클래스, cls, cls클래스, 마이바흐, c class, e class, s class, cla class, cls class, c级, e级, s级, c 63, e 63, s 63, eqe, eqs, maybach, s580, 190e, 아우디 80, 아우디 100, a4, a5, a6, a7, a8, s4, s5, s6, s7, s8, rs5, rs7, a5 sportback, e tron gt, 이트론 gt, a6 e tron, 제타, 파사트, 아테온, 페이톤, 벤토, 보라, id 7, 파나메라, 타이칸, jetta, passat, passat cc, volkswagen cc, 폭스바겐 cc, arteon, phaeton, vento, bora, id7, panamera, taycan, opel insignia, insignia, vectra, omega, trabant',
    // 영국·스웨덴·이탈리아·프랑스·체코
    '재규어 xe, 재규어 xf, 재규어 xj, 재규어 s타입, 재규어 x타입, xe, xf, xj, xj6, xj8, s type, x type, 벤틀리 플라잉스퍼, 플라잉스퍼, 뮬산, 아르나지, flying spur, mulsanne, arnage, 롤스로이스 고스트, 롤스로이스 팬텀, 고스트, 팬텀, ghost, phantom, silver shadow, silver seraph, 라피드, 라곤다, rapide, lagonda taraf, 기블리, 콰트로포르테, ghibli, quattroporte, 줄리아, giulia, alfa 156, alfa 159, alfa 166, s40, s60, s80, s90, volvo 240, volvo 740, volvo 850, volvo 940, es90, 폴스타 2, 폴스타 5, polestar 2, polestar 5, saab 9 5, saab 900, 푸조 405, 푸조 406, 푸조 407, 푸조 408, 푸조 508, 푸조 607, peugeot 301, peugeot 405, peugeot 406, peugeot 407, peugeot 408, peugeot 508, peugeot 604, peugeot 605, peugeot 607, 시트로엥 c5, 시트로엥 c6, citroen c5, citroen c6, citroen ds, ds 5, ds 9, ds5, ds9, laguna, latitude, talisman, fluence, renault symbol, dacia logan, 스코다 슈퍼브, superb, rapid, lancia thema, lotus emeya, emeya, rover 75, mg 5, mg 6, mg 7',
    // 일본
    '캠리, 코롤라, 아발론, 크라운, 센추리, 미라이, 프리미오, 알리온, 마크 x, 어코드, 시빅, 레전드, 인사이트, 알티마, 맥시마, 센트라, 티아나, 스카이라인, 써니, 푸가, 시마, 블루버드, 마쓰다 6, 아텐자, 레거시, 임프레자 wrx, 랜서, 갤랑, 렉서스 es, 렉서스 is, 렉서스 ls, 렉서스 gs, 인피니티 g, 인피니티 m, q50, q70, g35, g37, m35, m37, m56',
    'camry, corolla, corolla altis, corolla axio, avalon, crown, crown sedan, century, mirai, premio, allion, mark x, mark ii, chaser, cresta, aristo, altezza, carina, corona, vios, belta, accord, civic, legend, inspire, honda city, honda clarity, clarity, grace, acura tl, acura tsx, acura ilx, acura tlx, acura rlx, acura rl, integra sedan, altima, maxima, sentra, teana, sylphy, sunny, nissan versa, skyline, fuga, cima, cedric, gloria, bluebird, primera, almera, laurel, mazda 6, mazda6, mazda 626, atenza, familia, legacy, wrx, wrx sti, impreza wrx, lancer, lancer evolution, galant, diamante, ciaz, lexus es, lexus is, lexus ls, lexus gs, lexus hs, infiniti g sedan, infiniti m, infiniti q45, infiniti q50, infiniti q70',
    'カムリ, カローラ, カローラアクシオ, アバロン, クラウン, センチュリー, ミライ, プレミオ, アリオン, マークx, アルテッツァ, アコード, シビック, レジェンド, インサイト, グレイス, スカイライン, フーガ, シーマ, シルフィ, ティアナ, マツダ6, アテンザ, レガシィ, ランサー, ギャラン, 凯美瑞, 卡罗拉, 雷凌, 亚洲龙, 威驰, 雅阁, 思域, 英诗派, 型格, 凌派, 天籁, 轩逸, 阿特兹, 昂克赛拉',
    // 미국·테슬라
    '모델 3, 모델 s, model 3, model s, 토러스, 퓨전, 몬데오, 머큐리 세이블, 크라운 빅토리아, 링컨 mkz, 링컨 mks, 링컨 콘티넨탈, 링컨 컨티넨탈, 타운카, 캐딜락 ats, 캐딜락 cts, 캐딜락 sts, 캐딜락 dts, 캐딜락 ct4, 캐딜락 ct5, 캐딜락 ct6, 캐딜락 드빌, 셀레스틱, 크라이슬러 300, 세브링, 닷지 차저, 닷지 다트, 네온, 어벤저, taurus, ford fusion, fusion, mondeo, crown victoria, five hundred, mercury sable, mercury milan, grand marquis, falcon, lincoln mkz, mkz, lincoln mks, mks, lincoln continental, lincoln ls, town car, ats, cts, dts, ct4, ct5, ct6, cadillac xts, cadillac sts, seville, deville, celestiq, caprice, chevrolet ss, cobalt, cavalier, lumina, chevrolet sail, pontiac g6, pontiac g8, grand prix, bonneville, buick lacrosse, lacrosse, regal, lesabre, buick verano, park avenue, 君威, 君越, saturn ion, saturn aura, chrysler 200, chrysler 300, chrysler 300c, 300c, sebring, concorde, lhs, dodge charger, dodge dart, dodge avenger, dodge intrepid, neon, stratus, 루시드 에어, lucid air',
    // 중국
    '씰, byd seal, seal, 海豹, byd han, 比亚迪 汉, 比亚迪 秦, 秦 plus, 秦 l, byd qin, byd e2, byd e3, 驱逐舰 05, 蔚来 et5, 蔚来 et7, 蔚来 et9, nio et5, nio et7, nio et9, et5, et7, 小鹏 p5, 小鹏 p7, xpeng p5, xpeng p7, mona m03, 极氪 007, zeekr 007, 小米 su7, 샤오미 su7, xiaomi su7, su7, 智界 s7, 享界 s9, 尊界 s800, 红旗 h5, 红旗 h7, 红旗 h9, hongqi h5, hongqi h9, hongqi l5, 红旗 l5, 帝豪, 博瑞, 星瑞, geely emgrand, 逸动, 长安 uni v, 艾瑞泽, 荣威 i5, 名爵 5, 名爵 6, 名爵 7, 零跑 c01, 零跑 s01, 朗逸, 速腾, 宝来, 迈腾, 帕萨特, 凌渡, 桑塔纳, 捷达, 辉昂, 福克斯, 蒙迪欧, 英朗, 科鲁兹, 迈锐宝, 伊兰特, 名图, 菲斯塔, 悦动, 朗动, 索纳塔, 索九, santana, lavida, sagitar, magotan',
  ],
  COUPE: [
    // 국산
    '제네시스 쿠페, 투스카니, 티뷰론, 스쿠프, 엘란, 스피라, genesis coupe, tiburon, tuscani, scoupe, 칼리스타, g2x, 지투엑스, forte koup, 포르테쿱, 아반떼 쿠페, 카마로, 콜벳, 콜벳 스팅레이',
    // 독일
    '2시리즈, 4시리즈, 6시리즈, 8시리즈, 2 series, 4 series, 6 series, 8 series, 2系, 4系, 6系, 8系, bmw i8, i8, bmw z1, z1, z3, z4, z8, m1, m2, m4, m6, m8, 1m, cle, cle클래스, clk, clk클래스, sl클래스, slk, slk클래스, slc, slr 맥라렌, sls amg, sls, amg gt, cl클래스, cle class, clk class, sl class, slk class, cl class, slr mclaren, mercedes sl, tt, tts, tt rs, r8, audi r8, a5 coupe, a5 쿠페, rs5 coupe, 911, 포르쉐 911, 카레라, 타르가, 박스터, 카이맨, 카레라 gt, 포르쉐 918, 포르쉐 718, 포르쉐 928, 포르쉐 944, 포르쉐 968, 911 turbo, porsche 356, porsche 911, porsche 718, porsche 918, porsche 928, porsche 930, porsche 944, porsche 959, porsche 964, porsche 968, porsche 991, porsche 992, porsche 993, porsche 996, porsche 997, 718, carrera, carrera gt, targa, boxster, cayman, gt3 rs, porsche gt3, opel calibra, opel gt, opel speedster, volkswagen eos, corrado, karmann ghia, artura spider',
    // 이탈리아
    '페라리, 라페라리, 포르토피노, 페라리 로마, 캘리포니아 t, 아말피, 12 칠린드리, 테스타로사, ferrari, laferrari, portofino, ferrari roma, california t, ferrari california, 296 gtb, 296 gts, 488 gtb, 488 pista, 458 italia, f8 tributo, f12 berlinetta, 812 superfast, sf90, sf90 stradale, f40, f50, ferrari enzo, f355, f360, f430, ferrari 360, ferrari 599, ferrari 612, testarossa, 람보르기니, 우라칸, 아벤타도르, 가야르도, 무르시엘라고, 레부엘토, 테메라리오, 디아블로, 쿤타치, huracan, aventador, gallardo, murcielago, revuelto, temerario, diablo, countach, miura, reventon, 그란투리스모, 그란카브리오, 마세라티 mc20, mc20, mcpura, granturismo, grancabrio, maserati 3200, alfa 4c, 4c, alfa brera, brera, alfa gt, alfa spider, 8c competizione, fiat coupe, fiat 124 spider, 124 spider, abarth 124, 파가니, 존다, 와이라, pagani, zonda, huayra, utopia, de tomaso, pantera',
    // 영국·프랑스·북유럽
    '애스턴마틴, 애스턴 마틴, 밴티지, 뱅퀴시, 발할라, 발키리, db9, db11, db12, dbs, db7, db5, aston martin, vantage, vanquish, valhalla, valkyrie, virage, 맥라렌, 아투라, mclaren, artura, 720s, 750s, 765lt, 650s, 570s, 540c, 600lt, mp4 12c, mclaren p1, mclaren f1, mclaren gt, 로터스, 엘리스, 엑시지, 에보라, 에미라, 에바이야, lotus elise, elise, exige, evora, emira, evija, lotus esprit, esprit, lotus elan, lotus europa, 재규어 f타입, 재규어 xk, f type, xk, xkr, xk8, xjs, xj220, e type, 벤틀리 컨티넨탈, 컨티넨탈 gt, 콘티넨탈 gt, 아주어, continental gt, continental gtc, bentley azure, brooklands, 롤스로이스 레이스, 레이스, 롤스로이스 던, 스펙터, wraith, rolls royce dawn, spectre, 케이터햄, caterham, 모건, morgan plus four, morgan, triumph tr6, triumph spitfire, mg cyberster, cyberster, mg tf, mgb, mg midget, tvr griffith, 부가티, 베이론, 시론, 투르비용, bugatti, veyron, chiron, tourbillon, divo, 코닉세그, koenigsegg, agera, jesko, regera, gemera, rimac nevera, nevera, 알핀 a110, alpine a110, a110, alpine a310, 푸조 rcz, rcz, 푸조 206cc, 206cc, 207cc, 307cc, 308cc, 메간 cc, volvo c70, c70, volvo p1800, 폴스타 1, 폴스타 6, polestar 1, polestar 6, ktm x bow',
    // 일본
    '수프라, gr 수프라, 도요타 86, gr86, 셀리카, 솔라라, 렉서스 rc, 렉서스 lc, 렉서스 sc, lfa, 스카이라인 gt r, gt r, 페어레이디 z, 350z, 370z, 실비아, 180sx, 240sx, rx 7, rx 8, 미아타, 로드스터, mx 5, 마쓰다 mx 5, brz, nsx, s2000, 인테그라, 프렐류드, crx, cr z, 이클립스, 3000gt, gto, fto, 인피니티 q60, 인피니티 g 쿠페, q60, 혼다 비트, 카푸치노',
    'supra, gr supra, toyota 86, gt86, gr 86, scion fr s, celica, solara, mr2, mr s, sera, soarer, corolla levin, sprinter trueno, ae86, 2000gt, lexus rc, lexus lc, lexus sc, lexus lfa, sc430, skyline gt r, nissan gt r, gtr, fairlady z, nissan z, nissan 300zx, 300zx, silvia, 200sx, rx7, rx8, miata, mx5, mazda roadster, mazda cosmo, mazda mx 3, honda nsx, acura nsx, honda beat, s660, s800, prelude, integra, integra type r, rsx, cr x, del sol, crz, eclipse, eclipse spyder, cappuccino, svx, infiniti g coupe, infiniti q60',
    'スープラ, セリカ, ソアラ, フェアレディz, シルビア, ロードスター, インテグラ, プレリュード, ビート, エス2000, カプチーノ, コスモ',
    // 미국
    '머스탱, 머스탱 쉘비, 썬더버드, 포드 gt, 카이만 gt4, 닷지 챌린저, 챌린저, 닷지 바이퍼, 바이퍼, 크로스파이어, 솔스티스, 파이어버드, 캐딜락 엘도라도, 캐딜락 xlr, 테슬라 로드스터, mustang, shelby, shelby gt500, cobra, thunderbird, ford gt, ford gt40, ford probe, mercury cougar, camaro, corvette, corvette stingray, stingray, monte carlo, chevelle, bel air, firebird, trans am, pontiac gto, solstice, fiero, saturn sky, eldorado, xlr, cadillac elr, elr, ct5 coupe, challenger, dodge challenger, viper, dodge viper, barracuda, crossfire, prowler, tesla roadster, delorean, 드로리안, buick riviera, mark viii, hennessey venom',
    // 중국
    '仰望 u9, yangwang u9, 昊铂 ssr, 科迈罗',
  ],
  SUV: [
    // 국산
    '쏘렌토, 소렌토, 싼타페, 산타페, 투싼, 투산, 스포티지, 스포티지 r, 팰리세이드, 펠리세이드, 코나, 셀토스, 니로, stonic, 모하비, 베뉴, 넥쏘, 스토닉, 베라크루즈, 맥스크루즈, 테라칸, 갤로퍼, 록스타, 레토나, 아이오닉 5, 아이오닉 9, 렉스턴, 코란도, 뉴코란도, 티볼리, 토레스, 토레스 evx, 액티언, 카이런, 콜레오스, 그랑 콜레오스, 아르카나, 캡처, 캡쳐, 필랑트, 세닉, 트랙스, 트랙스 크로스오버, 트레일블레이저, 이쿼녹스, 트래버스, 타호, 서버번, 캡티바, 윈스톰, 윈스톰 맥스, qm3, qm5, qm6, xm3, ev3, ev5, ev6, ev9, ev2, gv60, gv70, gv80, gv90',
    'sorento, santa fe, tucson, sportage, palisade, kona, seltos, niro, mohave, borrego, venue, nexo, veracruz, terracan, galloper, ix20, ix35, ix55, creta, bayon, hyundai exter, kia sonet, sonet, syros, telluride, ioniq 5, ioniq 9, rexton, korando, tivoli, torres, actyon, kyron, trax, trailblazer, captiva, 胜达, 途胜, 狮跑, 智跑, 傲跑, 索兰托, 帕里斯帝',
    // BMW·미니·벤츠
    'x1, x2, x3, x4, x5, x6, x7, x3m, x4m, x5m, x6m, ix, ix1, ix2, ix3, bmw xm, xm, 컨트리맨, 페이스맨, 미니 에이스맨, countryman, paceman, aceman, gla, glb, glc, gle, gls, glk, gl클래스, ml클래스, g클래스, g바겐, 지바겐, 겔렌데바겐, gla클래스, glb클래스, glc클래스, gle클래스, gls클래스, glk클래스, eqa, eqb, eqc, eqe suv, eqs suv, 마이바흐 gls, gla class, glb class, glc class, gle class, gls class, glk class, gl class, ml class, m class, g class, g wagon, g wagen, gelandewagen, glc coupe, gle coupe, maybach gls, maybach eqs suv, g级, gla级',
    // 폭스바겐 그룹·오펠
    '티구안, 티구안 올스페이스, 투아렉, 투아레그, 티록, 티크로스, 타이런, 아틀라스, 테라몬트, id 4, id 5, id 6, tiguan, tiguan allspace, touareg, t roc, t cross, tayron, taigo, taos, tharu, atlas, atlas cross sport, teramont, id4, id5, id6, q2, q3, q4, q5, q6, q7, q8, sq2, sq5, sq6, sq7, sq8, rs q3, rs q8, rsq3, rsq8, q4 e tron, q6 e tron, q8 e tron, e tron, 이트론, 아우디 e 트론, 카이엔, 마칸, 카이엔 쿠페, cayenne, cayenne coupe, macan, 벤테이가, bentayga, 우루스, urus, 카록, 코디악, 카미크, 엔야크, 엘록, karoq, kodiaq, kamiq, enyaq, elroq, kushaq, ateca, arona, tarraco, cupra formentor, formentor, tavascan, cupra ateca, terramar, 모카, 그랜드랜드, 크로스랜드, mokka, grandland, crossland, frontera, antara, 途观, 途观 l, 途岳, 途昂, 途铠, 探岳, 探歌, 探影, 昂科威, 昂科拉, 昂科旗',
    // 영국·이탈리아·프랑스·스웨덴
    '레인지로버, 레인지로버 스포츠, 레인지로버 이보크, 레인지로버 벨라, 디펜더, 디스커버리, 디스커버리 스포츠, 프리랜더, 이보크, 벨라, range rover, range rover sport, range rover evoque, range rover velar, defender, discovery, discovery sport, freelander, evoque, velar, lr2, lr3, lr4, 揽胜, 卫士, 发现, f페이스, e페이스, i페이스, f pace, e pace, i pace, 컬리넌, cullinan, dbx, dbx707, 애스턴마틴 dbx, 엘레트라, lotus eletre, eletre, 이네오스 그레나디어, ineos grenadier, grenadier, 푸로산게, 페라리 푸로산게, purosangue, ferrari purosangue, 르반떼, 그레칼레, levante, grecale, 스텔비오, 토날레, 주니어 엘레트리카, stelvio, tonale, alfa romeo junior, 피아트 500x, 피아트 500l, 피아트 600, fiat 500x, fiat 500l, fiat 600, 500x, freemont, 푸조 2008, 푸조 3008, 푸조 4008, 푸조 5008, e 2008, peugeot 2008, peugeot 3008, peugeot 4008, peugeot 5008, e 3008, e 5008, 시트로엥 c3 에어크로스, 시트로엥 c5 에어크로스, 칵투스, c4 cactus, citroen c3 aircross, citroen c5 aircross, c5 aircross, c3 aircross, ds 7, ds 3 크로스백, ds7, ds 7 crossback, ds 3 crossback, 카자르, 오스트랄, 라팔, 심비오즈, captur, kadjar, koleos, arkana, austral, renault rafale, symbioz, scenic e tech, renault 4, renault scenic, duster, 다치아 더스터, dacia bigster, bigster, alpine a390, xc40, xc60, xc70, xc90, ex30, ex40, ex60, ex90, ec40, volvo c40, c40, 폴스타 3, 폴스타 4, polestar 3, polestar 4, saab 9 4x, saab 9 7x, mg zs, mg hs, mg ehs, mg rx5, lada niva, niva, uaz patriot',
    // 도요타·렉서스·혼다·어큐라
    '라브 4, 라브포, 하이랜더, 랜드크루저, 랜드크루저 프라도, 프라도, 4러너, 시퀘이아, 벤자, 해리어, 코롤라 크로스, 야리스 크로스, 크라운 크로스오버, 크라운 시그니아, bz4x, 렉서스 nx, 렉서스 rx, 렉서스 ux, 렉서스 gx, 렉서스 lx, 렉서스 rz, 렉서스 lbx, 렉서스 tx, 파일럿, 혼다 패스포트, 크로스투어, 엘리먼트, 프롤로그, rav 4, highlander, grand highlander, kluger, land cruiser, land cruiser prado, prado, 4runner, sequoia, venza, harrier, corolla cross, yaris cross, crown crossover, crown sport, crown signia, crown estate, fj cruiser, fj 크루저, fortuner, rush, raize, rocky, c hr, bz3x, bz5x, urban cruiser, lexus nx, lexus rx, lexus ux, lexus gx, lexus lx, lexus rz, lexus lbx, lexus tx, lbx, cr v, hr v, zr v, wr v, br v, honda vezel, vezel, honda pilot, pilot, honda passport, honda element, prologue, crosstour, e ny1, elevate, acura mdx, mdx, acura rdx, rdx, acura zdx, zdx, acura adx, adx',
    // 닛산·인피니티·마쓰다·스바루·미쓰비시·스즈키·다이하쓰
    '엑스트레일, 닛산 로그, 캐시카이, 쥬크, 주크, 무라노, 패스파인더, 아르마다, 패트롤, 엑스테라, 닛산 킥스, 아리야, 인피니티 qx, 인피니티 fx, 인피니티 ex, fx35, fx37, fx50, ex35, ex37, qx30, qx50, qx55, qx56, qx60, qx70, qx80, 포레스터, 아웃백, 크로스트랙, 트라이베카, 솔테라, 어센트, 파제로, 아웃랜더, 이클립스 크로스, asx, rvr, 짐니, 비타라, 그랜드 비타라, x trail, nissan rogue, rogue, rogue sport, qashqai, dualis, juke, murano, pathfinder, armada, patrol, xterra, terrano, nissan kicks, kicks, ariya, magnite, infiniti fx, infiniti ex, cx 3, cx 30, cx 4, cx 5, cx 50, cx 60, cx 7, cx 70, cx 8, cx 80, cx 9, cx 90, mx 30, mazda tribute, forester, outback, crosstrek, xv, subaru xv, tribeca, solterra, ascent, trailseeker, pajero, pajero sport, montero, montero sport, outlander, eclipse cross, xforce, destinator, endeavor, jimny, vitara, grand vitara, suzuki sx4, s cross, fronx, xl7, e vitara, terios',
    'ハリアー, ライズ, ヤリスクロス, カローラクロス, ランドクルーザー, ランクル, プラド, クラウンスポーツ, クラウンクロスオーバー, ヴェゼル, フォレスター, アウトバック, クロストレック, エクストレイル, キックス, アリア, ジューク, ムラーノ, パジェロ, アウトランダー, エクリプスクロス, ジムニー, ジムニーシエラ, エスクード, フロンクス, ロッキー, 荣放, 汉兰达, 皇冠陆放, 锋兰达, 普拉多, 兰德酷路泽, 威兰达, 奇骏, 逍客, 楼兰, 皓影, 冠道, 缤智, 欧蓝德, 森林人, 傲虎',
    // 미국·테슬라·전기차 새 회사
    '모델 x, 모델 y, 주니퍼, model x, model y, 랭글러, 그랜드 체로키, 체로키, 컴패스, 레니게이드, 커맨더, 패트리어트, 지프 어벤저, 왜고니어, 그랜드 왜고니어, wrangler, grand cherokee, cherokee, jeep compass, compass, renegade, jeep commander, jeep patriot, jeep liberty, jeep avenger, jeep recon, wagoneer, wagoneer s, grand wagoneer, 익스플로러, 이스케이프, 포드 엣지, 브롱코, 브롱코 스포츠, 익스페디션, 쿠가, 푸마, 에코스포츠, 머스탱 마하 e, 마하 e, ford explorer, explorer, ford escape, escape, ford edge, bronco, bronco sport, expedition, excursion, ford flex, kuga, ford puma, ecosport, everest, ford territory, mustang mach e, mach e, 링컨 에비에이터, 에비에이터, 내비게이터, 노틸러스, 커세어, 링컨 mkc, 링컨 mkx, 링컨 mkt, aviator, navigator, nautilus, corsair, mkc, mkx, mkt, 에스컬레이드, 캐딜락 srx, 캐딜락 xt4, 캐딜락 xt5, 캐딜락 xt6, 리릭, 옵틱, 비스틱, escalade, escalade iq, srx, xt4, xt5, xt6, lyriq, optiq, vistiq, equinox, equinox ev, tahoe, suburban, traverse, blazer, blazer ev, groove, gmc 유콘, 유콘, gmc 아카디아, 아카디아, gmc 터레인, yukon, yukon xl, denali yukon, gmc acadia, acadia, gmc terrain, envoy, 허머, 허머 h2, 허머 h3, hummer, hummer h1, hummer h2, hummer h3, 엔비전, 앙코르, 엔클레이브, buick envision, envision, encore, encore gx, enclave, envista, rendezvous, 닷지 듀랑고, 듀랑고, 닷지 니트로, 닷지 저니, 호넷, durango, dodge nitro, dodge journey, dodge hornet, chrysler aspen, 리비안 r1s, rivian r1s, r1s, rivian r2, rivian r3, 피스커 오션, fisker ocean, 루시드 그래비티, lucid gravity, 빈패스트, vinfast, vf 6, vf 7, vf 8, vf 9, saturn vue, saturn outlook, pontiac aztek, 自由光, 牧马人, 指南者, 探险者, 锐界, 锐际, 探界者',
    // 중국
    '아토 3, 씨라이언, 씨라이언 7, atto 2, atto 3, sealion, sealion 5, sealion 6, sealion 7, sealion 8, 海狮, byd tang, byd song, byd yuan, 比亚迪 唐, 比亚迪 宋, 比亚迪 元, 宋 plus, 宋 pro, 宋 l, 元 plus, 元 up, 护卫舰 07, 方程豹, 豹 5, 豹 8, 仰望 u8, yangwang u8, denza n7, denza n8, denza n9, 腾势 n7, 腾势 n9, nio es6, nio es7, nio es8, nio ec6, nio ec7, 蔚来 es6, 蔚来 es7, 蔚来 es8, 蔚来 ec6, 蔚来 ec7, 乐道 l60, 乐道 l90, xpeng g3, xpeng g6, xpeng g7, xpeng g9, 小鹏 g3, 小鹏 g6, 小鹏 g7, 小鹏 g9, li auto l6, li auto l7, li auto l8, li auto l9, 理想 l6, 理想 l7, 理想 l8, 理想 l9, 理想 one, 理想 i6, 理想 i8, 问界 m5, 问界 m7, 问界 m8, 问界 m9, aito m5, aito m7, aito m9, 小米 yu7, 샤오미 yu7, xiaomi yu7, yu7, 智界 r7, 지커 7x, zeekr 7x, zeekr x, zeekr 9x, 极氪 7x, 极氪 9x, 阿维塔 07, 阿维塔 11, avatr 07, avatr 11, 哈弗, haval, haval h6, haval jolion, jolion, 坦克 300, 坦克 400, 坦克 500, 坦克 700, tank 300, tank 500, 魏牌 蓝山, 拿铁, 摩卡, 吉利 博越, 博越, 星越, 星越 l, 缤越, 豪越, 领克 01, 领克 05, 领克 06, 领克 08, 领克 09, 领克 900, lynk co 01, lynk co 08, geely atlas, geely coolray, coolray, 银河 e5, 银河 l7, 长安 cs35, 长安 cs55, 长安 cs75, cs55, cs75, cs95, uni t, uni k, uni z, 深蓝 s7, deepal s07, deepal s05, 奇瑞 瑞虎, 瑞虎, tiggo, 捷途, jetour, 山海, exeed, 星途, omoda, omoda 5, jaecoo, jaecoo 7, 名爵 zs, 名爵 hs, 荣威 rx5, 传祺 gs4, 传祺 gs8, 传祺 gs3, trumpchi gs8, 埃安 v, aion v, aion y, 零跑 c10, 零跑 c11, 零跑 c16, 零跑 b10, leapmotor c10, leapmotor b10, 红旗 hs3, 红旗 hs5, 红旗 hs7, 红旗 e hs9, hongqi hs5, hongqi hs9, 宝骏 510, 宝骏 悦也, 奕派 008, 岚图 free, voyah free, 猛士 917',
    // 인도
    'nexon, harrier ev, tata safari, tata punch, tata curvv, scorpio, xuv300, xuv400, xuv500, xuv700, xuv3xo, be 6, xev 9e, mahindra thar, thar, mahindra bolero, brezza, kiger',
  ],
  VAN: [
    // 국산
    '카니발, 스타리아, 스타렉스, 그레이스, 카렌스, 올란도, 트라제, 트라제 xg, 싼타모, 로디우스, 코란도 투리스모, 이스타나, 다마스, 카스타, 카스타나, 쏠라티, 봉고 코치, 봉고 3 코치, 프레지오, 베스타, 레조, 엑스트렉, 조이스, 파크타운, pv5, pv7, carnival, sedona, staria, starex, h 1, grand starex, solati, carens, rondo, trajet, orlando, rezzo, tacuma, rodius, stavic, istana, 카운티, 유니버스, 레스타, 레스타 버스, 마스터 버스, 에어로타운, 그린시티',
    // 유럽
    '스프린터, 비토, 비아노, v클래스, 메트리스, sprinter, vito, viano, v class, v级, metris, citan, eqv, eqt, 트랜스포터, 멀티밴, 카라벨, 샤란, 투란, 캐디, 크래프터, 폭스바겐 t6, id 버즈, transporter, multivan, caravelle, california van, volkswagen california, sharan, touran, caddy, crafter, routan, volkswagen t4, volkswagen t5, volkswagen t6, volkswagen t7, westfalia, id buzz, 威然, 途安, 르노 마스터, 마스터 밴, 캉구, 에스파스, 트래픽, renault master, kangoo, espace, trafic, grand scenic, scenic, lodgy, dacia jogger, jogger, 피카소, 그랜드 c4 피카소, 시트로엥 c4 피카소, 스페이스투어러, 베를링고, 점피, c4 picasso, grand c4 picasso, c4 spacetourer, grand c4 spacetourer, xsara picasso, spacetourer, berlingo, jumpy, citroen jumper, 푸조 트래블러, 푸조 리프터, peugeot traveller, peugeot expert, peugeot partner, peugeot rifter, rifter, peugeot boxer, peugeot 807, peugeot 806, 두카토, 도블로, ducato, doblo, fiat ulysse, scudo, fiat qubo, zafira, meriva, vivaro, opel combo, movano, seat alhambra, alhambra, bmw 2 gran tourer, gran tourer, 그란투어러, 볼보 em90, em90, volvo em90, maxus, ldv v80, iveco daily, 이베코 데일리',
    // 일본
    '시에나, 알파드, 벨파이어, 하이에이스, 노아, 복시, 에스콰이어, 시엔타, 에스티마, 프리비아, 위시, 이프섬, 아이시스, 그란에이스, 렉서스 lm, 오딧세이, 오디세이, 스텝왜건, 프리드, 스트림, 세레나, 엘그란드, 닛산 퀘스트, nv200, nv350, 캐러반, 프레사지, 마쓰다 5, 프리머시, 비안테, mpv, 델리카, 그란디스, 솔리오',
    'sienna, alphard, vellfire, hiace, granace, noah, voxy, esquire, sienta, estima, previa, proace, wish, ipsum, isis, innova, avanza, veloz, regius, townace, liteace, lexus lm, lm300h, lm350h, lm500h, odyssey, elysion, step wgn, stepwgn, freed, stream, mobilio, honda stepwagon, serena, elgrand, nissan quest, nv200, nv350, nv100, evalia, urvan, caravan, presage, lafesta, livina, clipper van, mazda 5, mazda5, premacy, biante, mazda mpv, bongo van, delica, delica d 5, grandis, xpander, solio, suzuki ertiga, ertiga, carry van, thor, roomy, atrai, hijet cargo, subaru exiga',
    'アルファード, ヴェルファイア, ハイエース, ノア, ヴォクシー, エスクァイア, シエンタ, エスティマ, ウィッシュ, アイシス, グランエース, タウンエース, オデッセイ, エリシオン, ステップワゴン, フリード, ストリーム, セレナ, エルグランド, キャラバン, プレマシー, ビアンテ, デリカ, デリカ d5, ソリオ, ルーミー, トール, エブリイ, アトレー, 埃尔法, 威尔法, 赛那, 格瑞维亚, 海狮 面包车, 奥德赛, 艾力绅',
    // 미국
    '타운앤컨트리, 크라이슬러 보이저, 퍼시피카, 그랜드 캐러밴, 닷지 캐러밴, 포드 트랜짓, 트랜짓, 트랜짓 커넥트, 이코노라인, 익스프레스 밴, 익스플로러 밴, 스타크래프트, 아스트로, 벤처, 사바나, 프로마스터, town country, town and country, voyager, grand voyager, chrysler pacifica, pacifica, grand caravan, dodge caravan, ford transit, transit, transit connect, transit custom, tourneo, tourneo custom, econoline, ford e150, ford e250, ford e350, ford galaxy, ford s max, windstar, freestar, ford aerostar, 全顺, chevrolet express, chevrolet express van, explorer van, starcraft, chevrolet astro, uplander, chevrolet venture, gmc savana, savana, gmc safari, pontiac montana, saturn relay, buick gl8, gl8, 别克 gl8, ram promaster, promaster, promaster city, 카누 라이프스타일, canoo lifestyle, zoox',
    // 중국
    '传祺 m6, 传祺 m8, 传祺 e8, 传祺 e9, trumpchi m8, 腾势 d9, denza d9, d9, 岚图 梦想家, voyah dream, 极氪 009, zeekr 009, 지커 009, 小鹏 x9, xpeng x9, 理想 mega, li auto mega, 魏牌 高山, 五菱 宏光, 宏光 s, 五菱 之光, 五菱 荣光, wuling hongguang, 大通 g10, 大通 g20, 菱智, 比亚迪 夏, 金杯 海狮, 嘉华, 库斯途, hyundai custo, custo, hyundai stargazer, stargazer',
  ],
  PICKUP: [
    // 국산
    '렉스턴 스포츠, 렉스턴 스포츠 칸, 코란도 스포츠, 액티언 스포츠, 무쏘 스포츠, 무쏘, 무쏘 ev, 무쏘 그랜드, 타스만, 싼타크루즈, 산타크루즈, tasman, santa cruz, rexton sports, korando sports, actyon sports, musso, musso ev, musso grand',
    // 미국
    '콜로라도, 실버라도, 아발란치, 시에라, 캐니언, 레인저, 레인저 랩터, 포드 매버릭, 매버릭, 포드 랩터, 랩터, 슈퍼듀티, 라이트닝, 글래디에이터, 닷지 램, 램 1500, 램 2500, 램 3500, 다코타, 사이버트럭, 허머 ev, 리비안 r1t, 캐딜락 ext, 에스컬레이드 ext, 링컨 마크 lt, 스카우트 테라, 릿지라인',
    'colorado, silverado, avalanche, chevrolet s 10, chevrolet ssr, chevrolet montana, el camino, gmc sierra, sierra, sierra ev, gmc canyon, canyon, f 100, f 150, f 250, f 350, f 450, f150 lightning, f 150 lightning, f 150 raptor, ford ranger, ranger, ranger raptor, ford raptor, super duty, ford maverick, courier, jeep gladiator, gladiator, dodge ram, ram 1500, ram 2500, ram 3500, ram 1500 trx, ram trx, ram rampage, dakota, cybertruck, hummer ev, hummer ev pickup, hummer h2 sut, hummer h3t, rivian r1t, r1t, escalade ext, lincoln mark lt, mark lt, scout terra, slate truck',
    // 일본·유럽·호주·중국
    '하이럭스, 하이럭스 챔프, 타코마, 툰드라, 나바라, 프론티어, 닛산 타이탄, l200, 트라이톤, 아마록, x클래스, 디맥스, 이스즈 디맥스, bt 50, 그레나디어 쿼터마스터, hilux, hilux champ, tacoma, tundra, toyota stout, land cruiser 79, navara, np300, nissan frontier, nissan titan, titan xd, triton, mitsubishi l200, raider, honda ridgeline, ridgeline, subaru baja, brat, mazda bt 50, mazda b series, isuzu d max, d max, amarok, x class, renault alaskan, alaskan, dacia duster pickup, fiat toro, fiat strada, fullback, peugeot landtrek, grenadier quartermaster, holden ute, holden commodore ute, falcon ute, ハイラックス, トライトン, ダットサン, 皮卡, 长城 炮, 长城炮, 山海炮, great wall wingle, great wall poer, gwm cannon, byd shark, 비야디 샤크, shark 6, 比亚迪 shark, 江铃 域虎, jac t8, jac t9, ldv t60, maxus t90, 雷达 rd6, riddara rd6, kg mobility musso, mahindra pik up',
  ],
  TRUCK: [
    // 국산
    '포터, 포터 2, 포터 일렉트릭, 봉고, 봉고 3, 봉고 ev, 봉고 프론티어, 마이티, 메가트럭, 파비스, 엑시언트, 트라고, 라보, 세레스, 리베로, 타이탄, 라이노, 파맥스, 노부스, 프리마, 더쎈, 맥쎈, 구쎈, 야무진, porter, bongo, k2500, k2700, h 100, mighty, xcient, pavise, labo, libero, daewoo novus, daewoo prima, 타타대우, st1, 현대 st1',
    // 해외
    '볼보 fh, 볼보 fm, 볼보 fmx, 스카니아, 만 트럭, 악트로스, 아테고, 아록스, 유니목, 이베코, 다프, 켄워스, 피터빌트, 프레이트라이너, 맥 트럭, 테슬라 세미, 이스즈 엘프, 히노, 캔터, 후소, volvo fh, volvo fm, volvo fmx, volvo fe, volvo fl, volvo vnl, scania, man tgx, man tgs, man tgm, man tgl, actros, atego, arocs, econic, unimog, iveco, eurocargo, stralis, s way, daf xf, daf xg, daf cf, daf lf, renault premium, kenworth, peterbilt, freightliner, cascadia, mack anthem, mack truck, western star, navistar, tesla semi, ford f 650, ford f 750, isuzu elf, isuzu npr, isuzu nqr, isuzu forward, isuzu giga, hino, hino dutro, hino ranger, hino profia, fuso canter, canter, fuso, dyna, toyoace, nissan atlas, nissan cabstar, ud trucks, ud quon, quon, mazda titan, townace truck, liteace truck, hijet truck, carry, super carry, acty, sambar truck, clipper truck, bongo truck',
    'エルフ, フォワード, ギガ, ヒノ, デュトロ, プロフィア, レンジャー 日野, キャンター, ファイター, スーパーグレート, ダイナ, トヨエース, アトラス, クオン, タイタン, ハイゼットトラック, キャリイ, アクティ, サンバートラック, 五十铃, 解放, 东风 天龙, 东风 天锦, 重汽 豪沃, 豪沃, 陕汽 德龙, 福田 欧曼, 福田 奥铃, 福田 时代, 江淮 帅铃, 五菱 小卡, 凯马, foton aumark, faw truck, sinotruk, howo, shacman, tata ace, ashok leyland, eicher',
  ],
}

/** 모델 이름을 하나도 못 찾았을 때만 보는 모양 이름 */
export const SHAPE_WORDS: Record<BodyType, readonly string[]> = {
  COMPACT: ['경차, 경형, 軽自動車, 微型车, kei car, city car'],
  HATCHBACK: ['해치백, 왜건, 웨건, 투어링, hatchback, wagon, estate, touring, sportback, sports tourer, shooting brake, ハッチバック, ワゴン, 两厢, 旅行车'],
  SEDAN: ['세단, 리무진, sedan, saloon, limousine, セダン, 轿车, 三厢'],
  COUPE: ['쿠페, 컨버터블, 카브리올레, 스파이더, 오픈카, coupe, convertible, cabriolet, cabrio, roadster, spider, spyder, クーペ, カブリオレ, 轿跑, 跑车, 敞篷'],
  SUV: ['suv, crossover, 크로스오버, 越野'],
  VAN: ['승합차, 미니밴, 캠핑카, van, minivan, mpv, camper, motorhome, ミニバン, キャンピングカー, 面包车, 商务车, 房车'],
  PICKUP: ['픽업, pickup, pick up, ピックアップ'],
  TRUCK: ['트럭, 화물차, 덤프, truck, lorry, トラック, 卡车, 货车'],
}

/** 뒤에 배기량·동력 숫자가 붙는 이름. 목록에 다 적을 수 없는 것만. 띄어 써도 맞게 붙인 꼴로 봄 */
export const MODEL_CODES: Record<BodyType, readonly RegExp[]> = {
  COMPACT: [],
  // BMW 118d·M135i, 벤츠 A200·B180
  HATCHBACK: [/^m?1[1-4]\d(?:d|i|e|xi|xd)$/, /^[ab](?:1[5-9]|2[0-5]|35|45)0?[des]?$/],
  // BMW 320d·530i·740Li·M340i, 벤츠 C200·E300de·S500, CLA·CLS, 렉서스 ES300h
  SEDAN: [
    /^m?[357][1-6]\d(?:d|i|e|li|ld|le|xi|xd)$/,
    /^[ces]\d{3}(?:d|e|de|l|cdi|cgi)?$/,
    /^cl[as](?:\d{2,3})d?$/,
    /^eq[es]\d{3}$/,
    /^(?:es|is|ls|gs|hs)[2-6]\d{2}[ht]?$/,
  ],
  // BMW 220i·430i·640d·M850i, 벤츠 CLK·CLE·SL·SLK, 렉서스 RC·LC
  COUPE: [/^m?[2468][1-5]\d(?:d|i|ci|xi|xd)$/, /^(?:clk|cle|cl|sl|slk|slc)\d{2,3}d?$/, /^[rl]c[2-5]\d{2}[ht]?$/],
  // BMW X·iX, 벤츠 GL·ML·G, 렉서스 NX350h, 볼보·인피니티
  SUV: [/^gl[abcesk]?\d{2,3}(?:d|e|de)?$/, /^ml\d{2,3}d?$/, /^g(?:350|400|450|500|550|580|55|63|65)d?$/, /^eq[abc]\d{3}$/, /^(?:nx|rx|ux|gx|lx|rz|tx)[2-7]\d{2}[ht]?$/, /^qx\d{2}$/, /^x[1-7]m\d{2}i?$/],
  VAN: [/^v(?:200|220|250|300)d?$/],
  PICKUP: [],
  TRUCK: [],
}

/** 만드는 차가 거의 한 종류인 회사. 이름도 모양도 모를 때 마지막으로 봄 */
export const MAKERS: Record<BodyType, readonly string[]> = {
  COMPACT: [],
  HATCHBACK: [],
  SEDAN: [],
  COUPE: ['페라리, 람보르기니, 맥라렌, 로터스, 부가티, 파가니, 코닉세그, 케이터햄, 모건, 알핀, ferrari, lamborghini, mclaren, lotus, bugatti, pagani, koenigsegg, caterham, morgan, alpine, フェラーリ, ランボルギーニ, マクラーレン, ロータス, 法拉利, 兰博基尼, 迈凯伦, 路特斯'],
  SUV: ['지프, 랜드로버, 허머, jeep, land rover, hummer, ジープ, ランドローバー, 吉普, 路虎'],
  VAN: [],
  PICKUP: [],
  TRUCK: ['스카니아, 만트럭, 이베코, 타타대우, 켄워스, 피터빌트, 프레이트라이너, 히노, scania, man truck, iveco, tata daewoo, kenworth, peterbilt, freightliner, hino, 日野'],
}

/** 제조사의 다른 표기. 숫자뿐인 이름을 제조사와 이어 볼 때 목록의 표기로 바꿈 */
export const MAKER_ALIASES: readonly (readonly [string, string])[] = [
  ['마쯔다', '마쓰다'],
  ['马自达', 'mazda'],
  ['토요타', '도요타'],
  ['トヨタ', 'toyota'],
  ['丰田', 'toyota'],
  ['プジョー', 'peugeot'],
  ['标致', 'peugeot'],
  ['フィアット', 'fiat'],
  ['菲亚特', 'fiat'],
  ['レクサス', 'lexus'],
  ['雷克萨斯', 'lexus'],
  ['ポールスター', 'polestar'],
  ['极星', 'polestar'],
  ['クライスラー', 'chrysler'],
  ['克莱斯勒', 'chrysler'],
  ['シトロエン', 'citroen'],
  ['雪铁龙', 'citroen'],
  ['비야디', 'byd'],
]
