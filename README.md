# 오도로그 (OdoLog)

[![CI](https://github.com/yvescobain/odolog/actions/workflows/ci.yml/badge.svg)](https://github.com/yvescobain/odolog/actions/workflows/ci.yml)

**정비할 때, 놓치지 마세요.**

정비와 주유를 적으면 다음 정비 시점과 연비를 대신 계산해 주는 차량 관리 앱입니다.
혼자 만들어 운영하고 있습니다. 웹은 공개했고, 같은 API 를 쓰는 iOS 앱은 출시를 준비하고 있습니다.

**써 보기 → <https://odolog.dev>** · 한국어·영어·일본어·중국어

![홈 화면. 차마다 지금 주행거리와 다가오는 정비를 주행거리 눈금 위에 보여 준다](docs/images/home.png)

| 차량 화면 | 다음 정비 | 연비 |
|---|---|---|
| ![지금 주행거리와 앞으로의 정비](docs/images/vehicle.png) | ![종류마다 남은 거리와 날짜](docs/images/next-service.png) | ![평균 연비와 최근 구간](docs/images/fuel.png) |

## 무엇을 할 수 있나

- **다음 정비** — 엔진오일·타이어 등 15종을 주행거리와 날짜 중 **먼저 오는 쪽**으로 계산합니다. 주기는 차마다 바꿀 수 있습니다
- **연비** — 가득 채운 주유 사이의 구간으로 계산합니다. 전기차는 전비를 따로 냅니다
- **유지비** — 정비·주유·보험·세금·주차를 월별로 모아 봅니다. 영수증 사진도 붙입니다
- **일정** — 정기검사·보험 만기·자동차세를 챙기고, 원하면 주 1회 메일로 알려 줍니다
- **함께 쓰기** — 가족을 초대해 차 한 대를 같이 기록합니다
- **iOS 앱** — 위젯, Siri, 연결이 없을 때 적어 두기

타던 차도 지금 주행거리와 기억나는 정비 몇 가지만 적으면 바로 시작할 수 있습니다.

## 한눈에

| | |
|---|---|
| 백엔드 | Java 17 · Spring Boot 4.2 · JPA · MariaDB · Flyway — API 58개 |
| 프론트엔드 | React 19 · TypeScript · Tailwind CSS · TanStack Query |
| iOS 앱 | Swift 6 · SwiftUI · 위젯 · Siri — 앱 스토어에는 아직 없음 |
| 테스트 | 백엔드 926 · 프론트 756 · 실제 브라우저 39 · iOS 화면 7 |
| 운영 | AWS 서버 한 대 · nginx · systemd · 매일 DB 백업 · 실패하면 되돌리는 배포 스크립트 |

## 신경 쓴 것 세 가지

### 1. 남의 기록을 볼 수 없게

누구의 요청인지는 서버의 세션에서만 확인합니다. 주소에는 1, 2, 3 대신 무작위 id 를 씁니다.
남의 차를 열면 "권한 없음"이 아니라 "없음"으로 답합니다. 그 차가 있다는 사실도 알려 주지 않기 위해서입니다.

### 2. 계산한 값은 저장하지 않게

주유 기록 하나를 고치면 그 뒤의 연비가 바뀝니다. 저장해 두면 틀린 값이 남습니다.
그래서 읽을 때마다 서버가 계산하고, 웹과 앱의 모든 화면이 그 결과를 그대로 씁니다.

### 3. 동시에 고쳐도 깨지지 않게

차를 지우는 중에 다른 탭에서 기록이 들어오면 오류가 났습니다. 그 차의 DB 행을 먼저 잠가 막았습니다.
진짜 MariaDB 에 두 요청을 동시에 보내는 테스트로 지키고, 잠금을 빼면 그 테스트가 실패하는 것까지 확인했습니다.

## 어떻게 생겼나

```mermaid
flowchart LR
    WEB["웹<br/>React"]
    IOS["iOS 앱<br/>SwiftUI"]
    NGX["nginx<br/>화면 파일 · HTTPS"]
    API["Spring Boot<br/>검증 · 권한 · 계산"]
    DB[("MariaDB<br/>기록 · 로그인 세션")]
    MAIL["메일 서버"]

    WEB --> NGX
    IOS --> NGX
    NGX -- "/api" --> API
    API --> DB
    API -. "가입 링크 · 알림" .-> MAIL
```

- 웹과 앱은 **같은 API 와 같은 로그인 방식**을 씁니다. 계산은 모두 서버가 하고, 화면은 단위와 언어만 바꿔 보여 줍니다
- 백엔드는 **기능마다 폴더 하나**입니다(`vehicle`, `maintenance`, `fuel` …). 어느 폴더를 열어도 컨트롤러·서비스·리포지토리가 같은 자리에 있습니다
- 기능끼리 아무렇게나 부르지 않도록 **의존 방향을 테스트가 검사**합니다

## 이렇게 정한 이유

| 정한 것 | 이유 | 대신 감수한 것 |
|---|---|---|
| JWT 대신 **세션 쿠키** | 비밀번호를 바꾸면 다른 기기의 로그인을 바로 끊을 수 있다 | CSRF 방어를 따로 만들었다 |
| 스키마는 **Flyway** 로 | Hibernate 의 자동 변경은 제약을 지우거나 바꾸지 않아, 테스트는 통과하고 실제 DB 만 안 바뀌는 일이 세 번 있었다 | 엔티티를 바꿀 때마다 SQL 을 함께 쓴다 |
| 테스트도 H2 가 아니라 **MariaDB** | 잠금과 정렬 규칙은 DB 마다 달라 다른 DB 로는 확인할 수 없다 | 테스트가 느려진다 |
| 가입은 **메일 링크**를 연 뒤에 비밀번호를 정함 | 남이 내 주소로 자기 비밀번호를 건 계정을 만들어 두지 못한다 | 메일이 안 가면 가입할 수 없다 |
| **Spring Security 없이** | 세션·CSRF·시도 제한이 어떻게 도는지 직접 만들며 익히려고 | 직접 테스트하고 관리해야 한다 |

보안에서 막은 것과 아직 못 막은 것은 [구조 안내의 보안](docs/GUIDE.md#보안)에 모두 적었습니다.

## 막혔던 문제

**`createdAt` 을 자동으로 채우려다 테스트가 두 번 깨졌습니다.**

1. 메인 클래스에 설정을 붙이자 컨트롤러 테스트 22개가 모두 실패했습니다. 이 테스트들은 JPA 를 띄우지 않는데 메인 클래스의 설정은 그대로 적용되기 때문이었습니다.
2. 별도 설정으로 옮기자 이번에는 리포지토리 테스트가 깨졌습니다. 그 설정을 읽지 않아 `created_at` 이 빈 채로 저장됐습니다.
3. 설정을 따로 두고 필요한 테스트에서만 불러오게 했습니다. 빠뜨리면 바로 오류가 나서 조용히 넘어가지 않습니다.

테스트 종류마다 스프링이 띄우는 범위가 다르다는 것을 이때 배웠습니다. 다른 문제들은 [트러블슈팅](docs/TROUBLESHOOTING.md)에 있습니다.

## 실행해 보기

맥 기준입니다. Java 17 · Node 26 · Homebrew 로 깐 MariaDB 12 가 필요합니다. DB 는 [한 번만 만들어 두면](docs/SETUP.md#1-스키마와-계정) 됩니다.

```
cd frontend && npm install && cd ..
./scripts/run-local.sh      # 서버와 화면을 함께 켬 → http://localhost:5173
```

메일 설정이 없어도 됩니다. 가입 링크가 `build/run-local.log` 에 찍힙니다.

```
./gradlew test                  # 백엔드 926개
cd frontend && npm run test     # 프론트 756개
cd frontend && npm run e2e      # 실제 브라우저 39개
```

IntelliJ·iOS 앱·메일 설정은 [실행과 검사](docs/SETUP.md)에 있습니다.

## 코드를 읽는다면

기능 하나를 위에서 아래로 따라가는 것이 가장 빠릅니다. **주유 기록 저장**을 추천합니다.

1. 화면 — [`FuelForm.tsx`](frontend/src/features/fuel/components/FuelForm.tsx)
2. 입구 — [`FuelRecordController.java`](src/main/java/com/odolog/app/fuel/FuelRecordController.java)
3. 규칙 — [`FuelRecordService.java`](src/main/java/com/odolog/app/fuel/FuelRecordService.java)
4. 연비 계산 — [`FuelSegment.java`](src/main/java/com/odolog/app/fuel/domain/FuelSegment.java)
5. 약속 — [`FuelRecordServiceTest.java`](src/test/java/com/odolog/app/fuel/FuelRecordServiceTest.java). 테스트 이름이 곧 이 코드가 지키는 약속입니다

| 더 알고 싶다면 | 문서 |
|---|---|
| 핵심만 짧게 | [ESSENTIALS](docs/ESSENTIALS.md) |
| 구조 그림, 기능별 규칙, API, 보안 | [구조 안내](docs/GUIDE.md) |
| 켜기, 테스트, 메일 설정 | [실행과 검사](docs/SETUP.md) |
| 겪은 문제와 해결 | [트러블슈팅](docs/TROUBLESHOOTING.md) |
| 색·글자·움직임 규칙 | [디자인 시스템](docs/DESIGN.md) |
| 서버와 배포 | [운영](docs/DEPLOY.md) |
| 코드 규칙 | [CLAUDE.md](CLAUDE.md) |
| 무엇을 왜 바꿨는지 | [작업 일지](HISTORY.md) |

## 남은 일

- iOS 앱을 앱 스토어에 올리기
- 약관·개인정보처리방침의 법률 검토
- 검색 노출 — 공개 화면을 미리 그린 HTML 로, 언어별 주소

## 라이선스

[MIT](LICENSE)
