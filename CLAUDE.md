# 오도로그 (OdoLog)

차량 관리 앱. 사용자가 자기 차량을 등록하고 정비 이력을 관리한다.

## 진행 방식 (가장 중요)

사용자는 Spring Boot / JPA 초보자이며, **코드를 한 줄씩 이해하면서 직접 작성하는 것**이
목표다. 한 번에 많은 코드를 쏟아내지 말 것.

각 단계마다:

1. 코드는 최소 단위로만 (파일 1~2개)
2. 새로 등장한 어노테이션·문법을 초보자 관점에서 한 줄씩 설명
3. 왜 그렇게 썼는지를 **대안과 비교해서** 설명 (예: EAGER 대신 LAZY를 쓰는 이유)
4. 작업이 하나 끝날 때마다 **커밋 메시지를 한 줄로 알려준다**

이해 확인 질문은 던지지 않는다. 설명 후 바로 다음 단계로 진행한다.

설명은 한국어로 한다.

**커밋과 푸시는 사용자가 직접 한다.** `git commit` / `git push` 를 대신 실행하지 않고,
쓸 커밋 메시지만 알려준다. "커밋할까요?" 라고 묻지도 않는다.

## 문서 작성 규칙

`docs/TROUBLESHOOTING.md` 에는 **사용자가 실제로 겪은 문제만** 적는다.

- 사실 그대로 쓴다. 꾸미거나 과장하지 않고, 극적으로 만들지 않는다.
- 형식: **증상 → 원인 → 해결**. 재현할 수 있는 명령어나 에러 메시지를 그대로 남긴다.
- 겪지 않은 문제, 겪을 법한 문제, 일반적인 팁은 적지 않는다. 실제로 막혔던 것만 남긴다.
- 문제를 겪은 시점에 바로 후보로 올리고, 무엇을 적을지는 사용자와 함께 정한다.

문서 역할 구분:

- `README.md` — 채용 담당자와 처음 보는 사람이 읽는 것. 무엇을 하는 앱인지, 신경 쓴 것, 정한 이유, 막혔던 문제 하나, 켜 보기, 읽을 순서.
  **200줄을 넘기지 않는다.** 존댓말, 짧은 문장. 자세한 것은 아래 셋에 두고 링크만 건다. 화면 사진(`docs/images/`)은 예시 계정으로 찍은 것 — 진짜 기록·번호판을 넣지 않는다.
  iOS CI 배지는 붙이지 않는다(GitHub 의 맥 실행기가 배정되지 않아 코드와 무관하게 빨개진다)
- `docs/GUIDE.md` — 코드를 읽을 사람용. **그림 넷·사용자 흐름으로 본 전체 로직·기능별 설명**·기술 스택·API 개요·보안. 패키지·흐름·표를 바꾸면 여기도 같이 고친다.
- `docs/SETUP.md` — 켜기·검사·메일·프로파일·옛 DB. 테스트 수는 여기와 README 의 "한눈에"·"실행해 보기" 세 곳.
- `docs/TROUBLESHOOTING.md` — 실제로 겪은 문제(위 규칙).
- `CLAUDE.md`(이 파일) — 지금 지켜야 할 것. 진행 방식, 개발 환경, 코드 설계 원칙, 구조 지도, 의존 방향.
- `docs/DESIGN.md` — 프론트엔드 디자인 시스템. 색·글자·모션·레이아웃 규칙.
- `docs/QA.md` — 로드맵, 눈 확인 체크리스트(Phase 6·7), 완료 판정 기준, 백로그.
- `docs/DEPLOY.md` — 운영 문서. `odolog.dev` 서버 구성·들어가기·새 버전 올리기·백업(2026-12-22). 서버 설정을 바꾸면 여기와 `deploy/` 를 같이 고친다. 비밀값·관리용 주소는 적지 않는다.
- `docs/APPSTORE.md` — iOS 앱을 폰에 깔고 앱 스토어에 올리는 순서, 적을 내용, 심사 설문.
- `docs/ESSENTIALS.md` — 주인(사용자)이 알아야 할 것만. 2분 설명·요청 흐름·표 열·설계 결정 다섯·면접 질문 (2026-12-10).
  사용자의 목표가 실사용 + 포트폴리오라 둔다. 설계 결정이나 구조가 바뀌면 여기 요약도 고친다.
- `HISTORY.md` — 작업 일지. 이미 끝난 것: 무엇을 왜 그렇게 정했는지. 최신순으로 쌓는다.
- `docs/REVIEW-2026-10-14.md` — 그날의 점검 기록. **고치지 않는다**(남은 항목은 QA 백로그로 옮겼다).
- `frontend/README.md` — 프런트 실행 명령만. 테스트 수처럼 자주 바뀌는 숫자는 적지 않는다.

**경위("전에는 ~였다")는 `HISTORY.md` 에만 둔다.** 규칙 문서에는 지금 지킬 것과 짧은 이유만 남긴다 —
같은 설명이 두 곳에 있으면 한쪽만 고치게 되고, 그때 규칙 쪽이 먼저 낡는다.
구조는 **폴더 단위 지도**만 적는다. 파일마다 적은 목록은 2026-10-05 에 걷어냈다(파일이 옮겨질 때마다 낡았다).

## 기술 스택

### 백엔드
- Spring Boot 4.2 / Java 17 / Gradle — 스타터가 기능별로 나뉘었다(`starter-webmvc`·`starter-flyway`·`starter-session-jdbc`, 테스트는 `starter-webmvc-test`·`starter-data-jpa-test`).
  **Flyway 는 스타터가 있어야 자동 설정이 돈다** — `flyway-core` 만 두면 마이그레이션 없이 뜬다
- Spring Data JPA (Hibernate 7.4), **Jackson 3**(`tools.jackson` — 애노테이션만 `com.fasterxml.jackson.annotation`), **Flyway**(스키마), **Spring Session JDBC**(세션을 DB 에)
- **방언은 `common/config/OdoLogMariaDBDialect`** — MariaDB 오류 1020(읽은 뒤 바뀐 행, 스냅숏 격리)을 잠금 실패로 분류해 409 로 보낸다.
  Hibernate 7 기본 방언은 이걸 일반 오류(500)로 둔다. 운영·테스트 설정 둘 다 적고 `ConfigParityTest` 가 같은지 본다
- **MariaDB 12.3.2** (MySQL 아님 — 아래 주의사항 참고)
- `spring-security-crypto`(BCrypt)만 쓴다. Spring Security 는 쓰지 않는다 — 세션·CSRF·시도 제한·보안 헤더는 직접 만들었다
- 패키지 루트: `com.odolog.app`

### 프론트엔드 (`frontend/`)
- Node 26 (Homebrew, `.nvmrc`) / React 19 / Vite 8 / TypeScript 7
- Tailwind CSS v4 (`@tailwindcss/vite` 플러그인) + shadcn/ui (Base UI)
- **TanStack Query**(`@tanstack/react-query`) — 모든 조회. 홈·차량 목록은 여러 차량을 합친 화면이라 떠나면 바로 버린다(`gcTime: 0`)
- 테스트: vitest + Testing Library(jsdom), 실제 브라우저 E2E 는 Playwright
- 린터는 ESLint가 아니라 **oxlint** (Vite 템플릿 기본값, Rust 기반)
- 개발 서버 `http://localhost:5173` — 백엔드 CORS 허용 주소(`odolog.cors.allowed-origins`)와 짝이다
- 저장소 루트의 `frontend/`. 백엔드(Gradle)와 완전히 분리되어 있고 서로 빌드에 관여하지 않는다
- 화면은 라우트 단위로 나눠 받는다(`App.tsx` 의 `lazy`). 소개·홈 갈림·로그인만 첫 번들에 있다 — 한 덩어리면 500kB 를 넘는다.
  로그인 뒤의 통계(`Dashboard`, 차트 포함)와 헤더의 언어 메뉴(Base UI Menu 가 팝업 위치 계산 라이브러리를 끌고 옴)도 지연 조각이다 — 메뉴는 받는 동안 같은 모양의 자리 버튼(`LanguageMenuPlaceholder`).
  react·react-router·TanStack Query 는 `vite.config.ts` 의 `react-vendor` 조각으로 따로 — 배포 뒤에도 캐시에서 쓴다. `node_modules` 전체로 넓히면 지연 조각만 쓰는 라이브러리까지 첫 화면에 끌려온다

## 개발 환경

세팅은 끝났다. 매번 재확인하지 말 것. 단, **DB 접속이 실패하면 계정 문제부터 의심한다**
(아래 "DB 접속 시 주의" 참고 — 한 번 크게 막혔던 지점이다).

- DB: MariaDB, `localhost:3306`, 스키마 `odolog` (utf8mb4 / utf8mb4_unicode_ci). 테스트는 `odolog_test`,
  `FlywayMigrationTest` 만 `odolog_migration_test`(스키마를 통째로 `clean` 해서 따로 — 같은 계정 `odolog_test` 가 쓴다)
- **스키마는 Flyway 가 만든다**(`src/main/resources/db/migration`). Hibernate 는 `ddl-auto: validate` 로
  엔티티와 맞는지 확인만 하고, 다르면 기동을 막는다.
  **엔티티를 바꾸면 V5… 마이그레이션을 같이 더한다** — 안 더하면 `FlywayMigrationTest` 가 실패한다.
  그 테스트는 컬럼 목록(DB 에만 남은 컬럼 포함)·nullable·유니크·길이·소수 자릿수·정렬 규칙·외래키·인덱스까지 엔티티와 대조한다(`SchemaDrift` 도우미).
  Hibernate 검증은 이것들을 보지 않는다 — 특히 옛 컬럼을 안 지우면 기본값 없는 NOT NULL 이 운영 INSERT 만 500 으로 만든다.
  운영 DB 는 첫 기동 때 V1 을 기준점으로 표시(`baseline-on-migrate`)하고 V2 부터 돌았다.
  **운영 스키마가 V1 과 같은지는 2026-10-06 에 한 번 대조했다**(임시 스키마에 V1~V3 를 돌려 컬럼·유니크·외래키 비교 — 일치).
  런타임 대조기는 없으므로, 운영 DB 를 손으로 고쳤다면 같은 방법으로 다시 대조한다.
- **`User` 의 동시 수정 보호는 MariaDB `innodb_snapshot_isolation=1`(11.8 부터 기본) 에 기댄다.** `User` 에 `@Version` 이 없는데도
  프로필 저장이 동시에 바뀐 비밀번호를 되돌리지 않는 것은, 잠그지 않은 스냅숏으로 읽은 행을 다른 트랜잭션이 바꿨으면 쓰기가 실패하기
  때문이다(`UserConcurrentUpdateTest`). 이 설정을 끄거나 다른 DB 로 옮기면 `@Version` 을 먼저 더한다
- **Flyway 로 옮긴 이유는 `ddl-auto: update` 의 함정 셋이다** — 제약을 추가는 해도 지우지 않고(9/7 번호판 유니크),
  `@Enumerated` 의 네이티브 `enum(...)` 컬럼 타입을 바꾸지 않고(9/16), `CHECK (type in (…))` 값 목록을 갱신하지 않는다(9/29).
  셋 다 **테스트(create-drop)는 통과하고 운영만 안 바뀌는** 모양이었다. 경위와 손으로 고친 SQL 은 `HISTORY.md` 와
  `docs/SETUP.md` 의 "2026-10-03 이전 DB" 절에 있다. 같은 실수를 다른 도구로 되풀이하지 않게:
  - **컬럼 단위 CHECK 는 `DROP CONSTRAINT` 로 안 지워진다.** ddl-auto 가 붙인 CHECK 는 컬럼 정의 안에 있어서 이름이
    컬럼명과 같아 보여도 표 단위 제약이 아니다. `IF EXISTS` 는 못 찾아도 오류 없이 넘어가 **Flyway 는 성공으로 기록한다**
    (V2 가 그랬고 V4 가 `MODIFY COLUMN` 으로 다시 정의해 지운다). 제약을 지우는 마이그레이션은 테스트에서 **실제 모양 그대로**
    재현하고, 운영에 적용한 뒤 `information_schema.CHECK_CONSTRAINTS` 로 확인한다
  - 새 enum 컬럼은 `@Enumerated` 가 아니라 **`@Convert`(enum 안의 `Converter`)** 로 매핑한다(`User.language`·`unitSystem`)
  - 제약을 바꿨으면 실제 상태를 `SHOW CREATE TABLE` 로 확인한다(`SHOW INDEX` 는 복합 유니크가 FK 인덱스를 대신할 때 목록에서 사라진다):

        /opt/homebrew/opt/mariadb/bin/mariadb --no-defaults -e "USE odolog; SHOW CREATE TABLE vehicles\G"

- **앱이 쓰는 계정은 `odolog`@localhost**. `odolog.*` 에만 권한이 있다.
  비밀번호는 어떤 파일에도 적지 않는다 — IntelliJ 실행 구성의 환경변수 `DB_USERNAME` / `DB_PASSWORD` 에만 있다.
  메일도 같다 — 개발용 전용 Gmail 주소와 앱 비밀번호가 같은 실행 구성의 `MAIL_USERNAME` / `MAIL_PASSWORD` 에만 있다(2026-12-13).
  `application.yml` 에는 `${DB_USERNAME:root}` / `${DB_PASSWORD:}` 형태로만 존재한다.
- 드라이버: `org.mariadb.jdbc:mariadb-java-client`, URL은 `jdbc:mariadb://`
- 실행: **IntelliJ IDEA**에서 `OdoLogApplication` 을 직접 실행한다. 실행 구성의 환경변수에 **`SPRING_PROFILES_ACTIVE=dev`**.
  기본 `application.yml` 은 운영에 안전한 값이라(로그·문서 끔, 쿠키 secure) 개발 편의는 `dev` 프로파일이 켠다 —
  프로파일을 빠뜨려도 개발 설정으로 뜨지 않게. Swagger 가 404 면 이 값이 빠진 것이다.
  Gradle 래퍼(`./gradlew`)는 프로젝트에 있으므로 빌드 확인은 터미널에서도 가능하다.
- API 문서: 앱 실행 후 `http://localhost:8080/swagger-ui.html` (스펙 JSON은 `/v3/api-docs`).
- 터미널에서 앱을 띄워 확인해야 할 때는 테스트 계정을 쓴다 (`odolog` 계정 비밀번호는 IntelliJ에만 있음):

      SPRING_PROFILES_ACTIVE=dev SPRING_DATASOURCE_URL='jdbc:mariadb://localhost:3306/odolog_test' \
      SPRING_DATASOURCE_USERNAME=odolog_test SPRING_DATASOURCE_PASSWORD=odolog_test ./gradlew bootRun

  (`odolog_test` 스키마는 테스트 실행 때마다 `create-drop`으로 초기화되므로 데이터가 남아도 무방하다.
  다만 테스트를 돌린 뒤라면 남은 `SPRING_SESSION`·`SPRING_SESSION_ATTRIBUTES` 를 먼저 지운다 — 비어 있지 않은 스키마는
  `baseline-on-migrate` 가 V1 을 적용된 것으로 치고 V2 부터 돈다.
  JDBC 유닉스 소켓 접속(`localSocket=`)은 시도해 봤으나 동작하지 않으니 시간 낭비하지 말 것.)
- E2E 용 백엔드는 `./gradlew bootTestRun`(테스트 설정, 18080). `npm run e2e` 가 알아서 띄운다

### DB 접속 시 주의

터미널의 `mysql` 명령어는 **MariaDB 클라이언트**이고, `~/.my.cnf` 에 오래된 비밀번호가
남아 있어 자동으로 전송된다. 그래서 `--no-defaults` 없이 접속하면 `Access denied` 가 난다.

    /opt/homebrew/opt/mariadb/bin/mariadb --no-defaults -e "USE odolog; SHOW TABLES;"

이 계정(`user@localhost`)은 **진단용으로만** 쓴다. 권한은 이렇게 되어 있다:

    GRANT ALL PRIVILEGES ON *.* TO `user`@`localhost`
      IDENTIFIED VIA mysql_native_password USING 'invalid' OR unix_socket

비밀번호 해시가 문자 그대로 `'invalid'` 라서 **비밀번호로는 절대 접속되지 않고**, 유닉스 소켓으로만
붙는다. JDBC는 TCP로 접속하므로 이 계정을 애플리케이션에 쓸 수 없다.
그래서 앱 전용으로 `odolog`@localhost 계정을 따로 만들었다:

    CREATE USER 'odolog'@'localhost' IDENTIFIED BY '<비밀번호>';
    GRANT ALL PRIVILEGES ON odolog.* TO 'odolog'@'localhost';

`*.*` 가 아니라 `odolog.*` 로 제한한 이유: 이 계정이 새어 나가도 다른 스키마(`for_125` 등)는
건드릴 수 없게 하기 위해서다.

### 탐색 시 무시할 경로

`.gradle/`, `.idea/`, `build/`, `.index-build/`, `frontend/node_modules/`, `frontend/dist/` 는 빌드·IDE 산출물이므로 읽지 않는다.

## 코드 설계 원칙

계속 지켜야 하는 규칙들. 어기려면 먼저 사용자에게 이유를 설명하고 동의를 받는다.
각 규칙이 생긴 경위는 `HISTORY.md` 에 날짜로 찾을 수 있다.

1. **Lombok을 쓰지 않는다.** 생성자·getter를 직접 작성한다. 어떤 코드가 생성되는지
   눈으로 보는 것이 학습 목적이기 때문. 도입할 만한 시점이 오면 그때 제안한다.
2. **setter를 열지 않는다.** 변경이 필요한 값만 `changeNickname()`, `updateOdometer()`
   처럼 의미 있는 이름의 메서드로 연다. 비즈니스 규칙은 엔티티 안에 둔다.
   주행거리는 의도가 셋이라 메서드도 셋이다: `updateOdometer()`(감소 시 409) · `liftOdometerTo()`(크면 올리고
   작으면 넘어감 — 정비·주유를 기록하다 따라오는 경로) · `correctOdometer()`(감소도 반영 — `force` 로만 닿는다).
3. **JPA 기본 생성자는 `protected`** 로 좁힌다.
4. **연관관계는 단방향으로 시작한다.** `User` 에 `@OneToMany` 를 넣지 않았다.
   DB 구조가 동일하고 양방향은 동기화 부담이 크기 때문. 필요해지면 그때 검토한다.
5. **`@ManyToOne` 에는 항상 `fetch = FetchType.LAZY`** 를 명시한다 (기본값이 EAGER라 N+1 유발).
   `optional = false` 와 `@JoinColumn(nullable = false)` 를 짝으로 쓴다.
6. **제약조건에는 이름을 직접 붙인다.** (`uk_vehicles_user_plate_number`, `fk_vehicles_user`)
   Hibernate가 짓는 해시 이름은 로그 추적이 불가능하다. 이름이 있어서 예외 처리기가 **제약 이름으로 409 코드를
   고르고**(`uk_users_email` → `EMAIL_DUPLICATE`), `FlywayMigrationTest` 가 유니크 제약을 이름으로 양방향 대조한다.
7. **시간 필드는 `BaseTimeEntity` 를 상속해서 얻는다.** `createdAt` 에는 `updatable = false`.
   새 엔티티는 `extends BaseTimeEntity` 만 하면 된다. 스위치는 `common/config/JpaAuditingConfig` 이고,
   **`@DataJpaTest` 는 그걸 자동으로 집어 가지 못하므로 리포지토리 테스트에 `@Import(JpaAuditingConfig.class)` 가 필요하다.**
   `OdoLogApplication` 에 두면 `@WebMvcTest` 가 전부 깨진다(JPA 메타모델이 비어 있음).
8. **타입 선택**: "없음"이라는 상태가 존재하는 값만 래퍼 타입(`Integer`), 아니면 기본형(`int`).
   PK는 저장 전 `null` 구분을 위해 항상 `Long`.
   **모르는 값은 0 이 아니라 `null` 이다** — 주유의 주유량·금액, 정비의 비용·그때 주행거리. 0 은 "0원에 했다"는
   다른 사실이고 연비를 0 으로 나누게 만든다. 더할 때만 `totalCostOrZero()`·`costOrZero()` 로 0 취급.
   부분 수정에서 "안 보냄"과 "비움"을 가르려면 `clearXxx` 플래그를 따로 둔다 — JSON 은 키 없음과 `null` 이
   서버에 똑같이 도착하고, `Optional` 로 감싸도 Jackson 이 키가 없을 때 `Optional.empty()` 를 채운다.
9. **테이블명은 복수형** (`users`, `vehicles`). `user` 는 예약어라 반드시 `users`.
9-1. **숫자 PK 는 서버 밖으로 내보내지 않는다.** URL·API 에는 12자 무작위 `public_id`(`common/domain/PublicId`)가 나간다.
    1,2,3… 은 남의 차를 못 열어도 **서비스 규모와 등록 순서**를 말한다.
    PK 를 UUID 로 바꾸지 않은 이유: 외래키가 따라 바뀌고, InnoDB 는 PK 순서로 행을 저장해서 무작위 PK 는
    넣을 때마다 중간에 끼워 넣는다. 인코딩(Hashids/Sqids)은 되돌릴 수 있어 숨기는 게 아니다.
    서비스는 공개 id 로 `findOwnedVehicle` 을 부른 뒤로는 `vehicle.getId()` 만 쓴다.
    기록은 `findByPublicIdAndVehicleId` — 공개 id 를 알아도 다른 차량 경로로는 못 건드린다.
    **정렬에는 공개 id 를 쓰지 않는다**(무작위라 "나중에 넣은 것"을 말하지 못한다) — 동점은 서버 안에서 숫자 id 로 가른다.
    **사용자 id 는 응답에 아예 싣지 않는다** — URL 에 안 나오고 화면이 쓰는 곳도 없다.
10. **로그인한 사용자 식별은 세션에서만 한다.** 요청 바디나 URL의 사용자 ID는 클라이언트가
    조작할 수 있으므로 신뢰하지 않는다 (`SessionConst.LOGIN_USER_ID`, `@LoginUser`).
11. **예외는 의미에 맞는 상태 코드로 세분화한다**: 400(입력 검증 실패) / 401(미인증) /
    403(권한 없음) / 404(리소스 없음) / 409(리소스 중복·동시 수정 `CONCURRENT_UPDATE`) / 413(본문이 너무 큼) /
    429(시도 과다). 405·415 는 스프링이 정한 그대로 둔다(`GlobalExceptionHandler` 가 `ResponseEntityExceptionHandler`
    를 이어받아 상태 코드는 부모에게 맡기고 본문만 우리 모양으로 바꾼다).
    서버 쪽 불변식이 깨진 경우(예: 세션엔 있는데 DB엔 없는 사용자)는 일부러 핸들러를 만들지 않고 500으로 흘려보내
    로그에 남긴다. **다만 500 에도 `ErrorResponse` 본문은 준다** — 스프링 기본 응답엔 `message` 가 없어 화면이
    "요청에 실패했습니다 (HTTP 500)" 밖에 말하지 못한다. 예외 문구는 내보내지 않는다(내부 사정이 실린다).
    **남의 자원에는 403 이 아니라 404 를 준다.** 403 은 "권한이 없다"와 동시에 **"있긴 하다"** 를 말한다.
    **문구까지 같아야 한다** — 상태 코드만 맞추고 메시지가 다르면 그 메시지가 대신 알려준다.
    **진짜 403 은 공유받은 차 하나다**(`VehicleService`). 공유받은 사람은 이미 그 차를 보므로 403 이 존재를 새로 알려 주지 않는다 —
    차량 정보 수정·삭제·주기 변경·공유 관리·줄이는 정정은 `findOwnedVehicle*`(주인만, 공유받은 사람 403·그 밖 404),
    기록 읽기·쓰기는 `findAccessibleVehicle*`(주인 + 공유받은 사람). 기록 쪽 기능은 뒤의 것만 부른다.
12. **예외는 전용 타입으로 던진다.** `IllegalArgumentException` 같은 JDK 범용 예외를 핸들러에
    매핑하지 않는다. 우리가 안 던진 예외까지 잡혀서 500이어야 할 것이 조용히 4xx로 나간다.
    상태 코드 하나당 예외 클래스 하나(`InvalidRequestException`(400)/`AuthenticationFailedException`(401)/
    `ForbiddenAccessException`(403)/`ResourceNotFoundException`(404)/`ConflictException`(409)/
    `TooManyRequestsException`(429)). 공통 부모는 `ApiException`(규칙 16).
    스프링·JPA 가 던지는 것 중 뜻이 분명한 것은 핸들러가 직접 번역한다 — 유니크 위반(409, 제약 이름으로 코드.
    원인 사슬을 끝까지 본다), 동시 수정·데드락(`ConcurrencyFailureException` → 409 `CONCURRENT_UPDATE`),
    잘못된 sort(`PropertyReferenceException` → 400). 유니크가 아닌 `DataIntegrityViolation` 은 500.
    `HttpMessageNotReadable`·`MethodArgumentNotValid` 는 `@ExceptionHandler` 가 아니라 **부모 메서드 덮어쓰기**다 —
    둘 다 두면 기동이 실패한다.
13. **서비스는 클래스에 `@Transactional(readOnly = true)`, 쓰기 메서드에만 `@Transactional`.**
    메서드 쪽이 클래스 쪽을 덮어쓴다. 새 메서드를 깜빡했을 때 기본이 안전한 쪽(읽기 전용)이라
    쓰기가 실패해서 바로 드러난다. 반대로 하면 아무 일도 안 일어나 영영 모른다.
    **예외는 BCrypt 를 도는 경로다.** `user/LoginService` 는 트랜잭션을 걸지 않는다 — 로그인은 세션을 저장한 **뒤**
    비밀번호가 그대로인지 다시 보는데, 그 재확인이 **새 트랜잭션**이어야 그 사이 커밋된 재설정·변경·탈퇴가 보인다
    (REPEATABLE READ 는 첫 조회 때 스냅숏을 잡는다). `UserService` 의 `login`·`verifyPassword`·`changePassword`,
    `AccountWithdrawalService.withdraw`, `PasswordResetService` 의 `request`·`confirm`, `SignUpService` 의 `request`·`complete`, `EmailChangeService` 의 `request`·`confirm` 은 `Propagation.NOT_SUPPORTED` — BCrypt(수십 ms) 동안 커넥션(풀 10)·사용자 행 잠금을 쥐지 않게.
    비밀번호 변경과 탈퇴는 BCrypt 를 먼저 하고 `TransactionTemplate` 안에서 `lockIfPasswordUnchanged` 로 잠그며 **맞춰 본 해시가 그대로인지만**
    본다(재설정 확정도 새 해시를 잠그기 전에 만든다). BCrypt 를 부를 때 트랜잭션이 없는지는 `UserServiceTransactionTest` 가 본다.
    **잠금이 필요한 경로는 첫 조회를 잠금 조회로 한다**(`findOwnedVehicleForUpdate`·`findByIdForUpdate`·`findLockedBy…`).
    기록 쓰기와 차량 삭제, 동시 가져오기, 같은 주소의 재설정 발급이 그렇다. 첫 조회여야 기다린 뒤에 앞선 쪽의 결과가 보인다.
    잠금 순서는 **사용자 행 → 차량·토큰 행**으로 맞춘다(반대면 데드락).
14. **주석은 한 줄 명사구로 쓴다.** 종결어미(`~한다` / `~이다`)를 붙이지 않고
    명사나 명사구로 끝낸다. `<b>` · `<p>` 같은 Javadoc 태그도 쓰지 않는다.

        // 계기판 값이 더 최신이면 차량 쪽도 갱신
        // 이력 먼저, 차량 나중 — FK 제약
        /** 정렬 고정. sort 파라미터 무시 — 연비 계산의 전제 */

    **무엇을 하는지 + 건드리면 안 되는 이유**까지만 담는다. 긴 논증과 대안 비교는
    이 문서에 있으므로 코드에서 되풀이하지 않는다. 길어야 세 줄이고, 그보다 길어지면 그건 설계 기록이라 여기로 옮긴다.
    경위("전에는 ~였다")·날짜·줄표(—) 연쇄·굵게·⚠️ 같은 기호는 주석에 쓰지 않는다. 줄표가 꼭 필요하면 한 번만.
14-1. **입력 문자열은 서비스가 `common/validation/InputText` 로 정리한다.**
    - 선택 입력(메모·정비 설명 등)은 `InputText.optional` — 앞뒤 공백을 지우고, 비면 `''` 가 아니라 `null`,
      짝 없는 서로게이트는 `?` 로(DB 가 그렇게 저장해서, 안 바꾸면 비교 열쇠가 어긋난다).
      그대로 두면 "없음" 이 두 모양이 되고 **내보낸 JSON 에도 그 차이가 그대로 나간다.**
    - 필수 입력(번호판·제조사·모델명·닉네임)은 `InputText.required` — 지운 뒤 비거나 보이지 않는 글자(한글 채움 문자·ZWJ·이형 선택자)만 남으면 400.
      번호판만 `InputText.plateNumber` — 가운데 공백까지 지운다(DB 는 가운데 공백을 글자로 봐서 같은 차가 둘로 들어간다).
    - 닉네임·번호판·제조사·모델명은 **한 줄**(`InputLimits.SINGLE_LINE_TEXT`) — 제어·서식 문자와 줄 구분자를 거부한다.
      `\P{Cntrl}` 은 ASCII 제어 문자만 뜻해 글자 방향 뒤집기(U+202E)가 통과했다. 합성 이모지의 ZWJ 는 허용.
      짝 없는 서로게이트도 거부한다(`\p{Cs}`) — 선택 입력처럼 `?` 로 바꾸지 않는 이유: 이름 칸에 정상 입력으로는 오지 않는다
    - 기록 날짜는 **1900-01-01 ~ 사용자의 오늘**(`UserToday.rejectOutOfRange`). 하한이 없으면 `-0001` 이 깨져 저장되고 연도 오타가 영영 '지남'
      `@NotBlank`(trim 기준)와 `\S` 는 전각 공백을 글자로 보고 통과시키므로 서비스에서 한 번 더 본다.
    - `trim()` 이 아니라 `InputText.strip` — 전각 공백(U+3000)과 `strip()` 이 남기는 NBSP·폭 없는 공백·BOM 까지 지운다
      (NBSP 닉네임이 헤더에서 빈 칸으로 보였다).
    - 자르는 자리는 서비스다 — DTO 접근자에서 자르면 부분 수정에서 "안 보냄"과 "지움"이 같아진다.
    - **"같은 번호판인가"는 DB 가 판단한다.** DB(unicode_ci)는 뒤 공백·대소문자·전각 숫자·악센트까지 같게 보는데,
      자바로 그 정렬 규칙을 흉내 내면 언젠가 갈린다. 차량 수정은 `existsBy…AndIdNot`(자기 자신 제외),
      가져오기는 `findLockedByOwnerIdAndPlateNumber` 로 묻는다.
15. **계정 존재 여부를 응답으로 알려주지 않는다.** 로그인·재설정·회원가입 모두.
    - 로그인은 실패 사유를 통일한다(없는 이메일도 "이메일 또는 비밀번호가 올바르지 않습니다").
      없는 계정의 실패도 횟수를 센다 — 안 세면 "빨리 답하는 쪽"이 곧 없는 계정이다.
    - **응답 시간도 같게 맞춘다.** 없는 이메일이어도 `dummyHash` 와 BCrypt 비교를 한 번 돌린다.
      `dummyHash` 는 같은 인코더(`common/config/PasswordEncoderConfig` 의 빈 하나)로 만든다 — 상수로 박으면 강도를 바꿀 때 혼자 옛 비용에 남는다.
    - 비밀번호 재설정은 가입 여부와 무관하게 204 를 주고 **메일 발송 실패까지 삼킨다**.
      **요청 스레드는 횟수만 센다** — 토큰 조회·저장·메일은 다른 스레드(대기 200개 상한, 넘으면 조용히 버림).
      그 자리에서 하면 가입된 주소만 DB 쓰기만큼 늦게 답한다.
    - **재설정 확정은 쓸 수 있는 토큰만 BCrypt 까지 간다**(`findUsableOwnerId` — 안 쓴·안 만료된 토큰). 이 경로엔 리미터가 없어서,
      쓴 토큰을 거르지 않으면 링크 하나로 BCrypt 를 끝없이 돌린다. 잠근 뒤의 `isUsable` 재확인은 그 사이 쓰인 경우용
    - **이메일은 출력 가능한 ASCII 만 받는다**(`InputLimits.EMAIL_CHARS`, 가입·로그인·재설정). DB(unicode_ci)는
      `kím@x.com` 을 `kim@x.com` 과 같게 봐서, 받으면 철자만 바꾼 주소가 같은 계정으로 로그인되면서 시도 횟수는 따로 세어진다.
    - **시도는 비교 전에 센다**(`acquire` 가 확인과 집계를 한 번에). 둘이 따로면 BCrypt 동안 동시 요청이 전부 확인을 통과한다.
    - **회원가입은 메일 링크를 눌러야 계정이 생긴다**(`user/SignUpService`). 링크 요청은 재설정처럼 늘 204, 일은 다른 스레드가 한다.
      이미 가입된 주소면 링크 대신 "이미 가입돼 있다" 메일만 그 주소로 간다 — 그래서 가입 화면도 존재를 알려 주지 않는다.
      **비밀번호는 링크를 연 뒤에 받는다**(`/signup/complete`). 폼에서 먼저 받으면 남이 내 주소로 자기 비밀번호를 건 링크를 보낼 수 있다(가입 전 탈취).
      가입 완료(`POST /api/users`)는 재설정 확정처럼 리미터 없이 **쓸 수 있는 토큰만 BCrypt 까지** 간다(`findUsableEmail`). 성공하면 그대로 세션을 만든다.
      대가: **운영에 메일 설정(SMTP)이 없으면 아무도 가입할 수 없다.** 409 `EMAIL_DUPLICATE` 는 링크를 받은 사이 다른 링크로 가입을 마친 경우에만 난다
      (링크를 연 사람은 주소의 주인이라 알려도 된다).
    - **`X-Forwarded-For` 는 코드에서 읽지 않는다** — 보내는 쪽이 적는 값이라 그대로 믿으면 헤더 한 줄로 제한을 빠져나간다.
      운영(`prod`)은 `server.forward-headers-strategy: native` 로 **톰캣이** 사설·루프백 주소(앞의 프록시)에서 온 요청만 그 헤더로 주소와 https 여부를 바꾼다 —
      없으면 프록시 뒤에서 모두가 프록시 IP 하나로 세이고 HSTS 가 안 나간다. 믿을 범위(`internal-proxies`)는 넓히지 않는다(`ConfigParityTest`).
      프록시는 `X-Forwarded-For $remote_addr`(손님이 보낸 값에 덧붙이지 않고 덮어씀 — 덧붙이면 사설 대역 손님의 위조 주소를 톰캣이 믿는다)·`X-Forwarded-Proto $scheme` 를 넘기고, 화면과 API 를 **같은 호스트**로 낸다(CSRF 쿠키를 화면 JS 가 읽어야 한다).
      IPv6 는 **앞 64비트로 묶어** 센다(`ClientIp`).
    - **리미터 키에는 반드시 용도 접두사를 붙인다.** 접두사가 없던 로그인 키에 `password-check:1` 을 넣어
      남의 비밀번호 변경·탈퇴를 잠글 수 있었다. 지금은 `login:`·`login-ip:`·`password-reset:`·`password-reset-ip:`·
      `signup:`·`signup-ip:`·`password-check:`·`email-change:`·`share-invite:`·`share-invite-day:`(둘 다 세션 사용자 id)·`email-change-day:`(하루 10번)·`mail-ip-day:`·`mail-wait:`·`kakao-ip:`·`google-ip:` 열다섯이다. 로그인 IP 키는 여러 사람이 한 IP 를 쓰므로 한도가 다섯 배(`acquireShared`)이고,
      **이메일 키는 IP 와의 짝(`login:이메일 IP`, 구분자는 이메일에 못 오는 공백)으로 10번, 계정 전체는 다섯 배**다 — 남의 주소로 한 곳에서 틀려도 잠기는 건
      그 짝뿐이고, 계정 전체를 잠그려면 다섯 곳 이상이 필요하다. **짝 구분자는 이메일에 올 수 없는 공백**이다 — `|` 였을 때는
      이메일 칸에 `주소|IP` 를 적어 남의 짝 키를 올릴 수 있었다. 재설정 요청·가입 링크 요청도 같다(셋 다 `acquirePaired`).
      계정 쪽 잠금으로 거절된 시도는 짝 키와 IP 키(`login-ip:`·`password-reset-ip:`·`signup-ip:`)에서 되돌린다 — 안 그러면 남이 잠근 동안 다시 누른 횟수로 자기 짝·IP 까지 잠긴다. 재설정을 마치면 짝 키까지 지운다(`forgetWithPairs`).
      대가로 같은 주소로 가는 재설정 메일 상한이 10통에서 IP 여럿이면 50통이 됐다.
      **성공한 로그인은 IP 키(`login-ip:`)에서 그 한 번만 되돌린다**(`refund`). `recordSuccess` 로 통째로 지우면 계정 하나로 성공을 끼워 실패 집계를 비운다.
      창은 **첫 시도부터 10분**(고정 창)이다. 공유 초대만 하루 창이 하나 더 있다(`acquireDaily`, 계정당 하루 30통 — 10분 한도만이면 하루 1,400통이라 발송 평판이 걸린다). 초대 메일 제목에는 닉네임을 싣지 않는다(우리 주소로 나가는 피싱 문구가 된다)
      잠겼을 때의 문구는 부르는 쪽이 넘긴다(안 그러면 가입 화면에 "로그인 시도가 너무 많습니다"가 뜬다).
    - **메일 발송 한도는 세 겹이다**(2026-12-23). 가입 링크·재설정 요청은 `MailRequestLimiter` 가 같은 주소 1분에 한 번(`mail-wait:`, 용도마다 따로)과
      IP 하루 30번(`mail-ip-day:`, 둘을 합쳐)을 세고, 모든 메일은 `common/mail/MailOutbox` 를 지나며 최근 24시간 400통에서 멈춘다.
      마지막 100통은 재설정·주소 변경만 쓴다. 전체 수만 DB(`mail_send_counts`)에 둔다 — 메모리면 배포마다 0 부터 센다. 2026-12-26 부터 운영은 Amazon SES(하루 5만 통)지만 한도는 그대로 둔다 — 쏟아진 요청에 요금과 발송 평판이 상하지 않게.
      **메일러는 `JavaMailSender` 를 직접 쓰지 않는다.** 요청을 받는 서비스는 일을 맡기기 전에 `mailer.requireCapacity()` 로 먼저 거절한다(받는 주소와 무관하게 같은 답).
      코드는 `MAIL_RESEND_WAIT`·`MAIL_REQUEST_DAILY_LIMIT`·`MAIL_DAILY_LIMIT` — `TOO_MANY_` 로 시작하면 화면이 분을 끼운 문구를 찾는다
    - **로그인은 세션을 저장한 뒤 비밀번호가 그대로인지 다시 본다**(`LoginService`, 규칙 13 의 예외). 맞춰 보는 60ms 사이에
      재설정·변경·탈퇴가 끝나면 그쪽의 세션 끊기를 이미 지나친 세션이 14일 남는다. 그래서 세션은 `flush-mode: immediate`.
    - 비밀번호 변경은 **지금 세션만 남기고**, 재설정·탈퇴는 **전부** 끊는다(`LoginSessionRegistry`). 변경하면 재설정 링크도 지운다.
    - **이메일 주소 변경**(`user/EmailChangeService`)은 현재 비밀번호를 확인한 뒤 새 주소로 링크를 보내고, 링크를 열고 버튼을 눌러야 바뀐다(로그인 불필요 — 다른 기기의 메일 앱).
      새 주소가 남의 계정이어도 늘 204 이고 그 주소에는 안내 메일만 간다(가입과 같은 비노출). 옛 주소에는 요청·완료 알림.
      **비밀번호 변경·재설정·탈퇴는 진행 중인 주소 변경 링크를 지운다** — 요청 알림 메일이 "본인이 아니면 재설정하라"고 권하는 근거다.
      바뀌면 지금 세션만 남기고 끊고, 옛 주소로 보낸 재설정 링크도 지운다. 그 사이 새 주소로 다른 계정이 생겼으면 409 `EMAIL_DUPLICATE`
      세션 종료·잠금 해제는 **커밋 뒤**(`afterCommit`) — Spring Session JDBC 는 세션 표를 별도 트랜잭션으로 다룬다.
    - **외부 로그인의 틀은 한 벌이다**(2026-12-26). `/api/auth/{provider}` 를 `SocialLoginController`·`SocialLoginService` 가 받고, 곳마다 다른 것(주소·응답 모양·믿을 이메일의 조건)만 `SocialClient` 구현에 둔다.
      더하는 순서: `SocialProvider` 값 → `XxxClient implements SocialClient` → `SocialClients` 의 `switch`(빠지면 컴파일 실패) → 설정 키 → 웹 `socialProvider`·문구 `social.<이름>`·라우트와 nginx 의 `/signup/<이름>`·두 화면의 401 제외 목록 → iOS `SocialProvider`. **보안 규칙을 구현마다 다시 적지 않는다.**
      state 쿠키(`odolog-{provider}-state`)·IP 키(`{provider}-ip:`)·돌아갈 주소는 이름으로 만들고, 가입 대기·연결 시도·교환권은 어느 곳의 것인지 함께 적어 다른 곳에서 쓰면 거절한다. `path()` 는 콘솔에 등록한 주소와 짝이라 바꾸지 않는다
    - **구글은 구글이 주인을 보증하는 주소만 믿는다**(`GoogleClient.trustedEmail`) — `email_verified` 이면서 `@gmail.com` 이거나 `hd`(회사·학교 도메인)가 있을 때. 다른 메일로 만든 구글 계정은 예전에 한 번 확인했을 뿐이라, 지금은 남이 쓰는 주소일 수 있다.
      못 믿는 주소면 `EMAIL_REQUIRED` — 이메일로 가입한 뒤 내 정보에서 연결하라고 안내한다. 누구인지는 토큰 응답의 `id_token` 에서 읽고, 서명은 구글에서 https 로 바로 받은 것이라 보지 않는다(**화면·앱이 보낸 `id_token` 을 받게 되면 서명 확인이 필요하다**).
    - **카카오 로그인**(`KakaoClient`, 아래 규칙은 구글도 같다)은 카카오가 본인 확인한 이메일(`is_email_valid`·`is_email_verified` 둘 다)일 때만 같은 주소의 계정에 연결하고,
      연결 뒤에는 이메일이 아니라 카카오 회원번호로 찾는다. 처음 온 사람은 닉네임을 정한 뒤에 계정이 생긴다 — 그 사이 회원번호·이메일은 화면이 아니라 세션에 10분.
      `state` 쿠키가 안 맞으면 카카오에 묻지 않는다. 토큰은 저장하지 않는다. 카카오로 가입한 계정의 비밀번호는 아무도 모르는 값의 BCrypt 해시이고 `users.password_set` 이 false 다.
      화면은 그 값으로 비밀번호를 묻는 폼(이메일 변경·탈퇴·연결 끊기) 대신 재설정 메일로 정하는 길을 낸다. 비밀번호를 정하는 곳은 `changePassword()` 만 부른다(true 로 바뀜).
      링크를 보낸 화면(웹 `SetPasswordCard`·iOS `SetPasswordView`)은 4초마다 `/me` 를 물어, 다른 기기에서 정해 401 이 오면 새 비밀번호로 로그인하는 화면으로 간다.
      로그인한 채로 붙이는 연결(내 정보, `POST /api/auth/kakao/link`)은 이메일을 보지 않는 대신 현재 비밀번호를 확인한다 — 잠깐 열린 화면에서 남이 자기 카카오를 붙이지 못하게.
      어느 계정에 붙일지는 세션에 두고(`state` 앞머리 `link.`), 돌아왔을 때 비밀번호가 그대로인지 다시 본다. 결과는 `/me?kakao=` 로. 끊기(`DELETE`)도 비밀번호를 확인하고 다른 세션을 끊는다.
      로그인 실패의 외부 로그인 안내는 가입 여부와 무관하게 누구에게나 같다 — 가려서 말하면 계정이 있다는 것까지 알려 준다.
      **비밀번호 재설정은 카카오 연결도 끊는다** — 메일함을 잠깐 가졌던 사람이 연결해 둔 카카오가 남지 않게. `KAKAO_CLIENT_ID`·`KAKAO_CLIENT_SECRET` 이 비면 이 기능만 꺼진다
      **iOS 앱**은 시스템 로그인 창에서 `start?app=<앱만 아는 값의 SHA-256>` 을 연다. 그 창은 앱과 쿠키를 나누지 않으므로 callback 은 세션을 만들지 않고 한 번짜리 교환권(`SocialAppTickets`, 메모리·2분)만
      `odolog://kakao?ticket=` 으로 넘기고, 앱이 원래 값과 함께 `POST …/app/login`(로그인)·`…/app/link`(연결, 앞서 `POST …/link` 로 비밀번호를 확인한 세션만)에 내야 자기 세션을 받는다.
      교환권이 `odolog://` 를 가로챈 다른 앱에 새도 원래 값 없이는 못 쓴다. 결과는 예외가 아니라 `outcome` 문자열
16. **오류는 코드로 말한다.** 우리 예외는 전부 `ApiException` 을 이어받고
    생성자가 `ErrorCode` 를 **필수로** 받는다. 응답은 `{ code, message, field?, retryAfterMinutes? }` 이고
    화면은 `code` 로 자기 언어의 문구를 고른다. `message` 는 로그·개발자용 한국어 원문이라
    **화면에 그대로 내보내지 않는다**(영어 사용자에게 한국어가 뜬다).
    코드를 더하면 세 곳을 같이 고친다: 백엔드 `ErrorCode`, 프론트 `shared/api/types.ts` 의 `ERROR_CODES`, 사전 네 벌의
    `errors.codes` — 앞의 둘은 `ErrorCodeSyncTest`, 마지막은 `errorMessage.test.ts` 가 빠진 것을 잡는다.
    여러 칸이 틀리면 `field` 는 **요청 레코드의 칸 순서로 첫 칸**이다(검증기는 순서 없는 집합을 줘서 그냥 고르면 실행마다 달라진다).
    **숫자 칸은 소수·문자열을 받지 않는다**(`spring.jackson` 의 `accept-float-as-int`·`allow-coercion-of-scalars` 끔) —
    기본값이면 `0.5` 가 0원으로 저장돼 규칙 8 이 깨진다. 화면의 단위 변환은 전부 반올림해서 보낸다.
17. **화면에 문구를 직접 적지 않는다.** 문구는 `shared/i18n/messages/{ko,en,ja,zh}.ts` 에만 있고
    화면은 `useI18n().t` 로 읽는다. 숫자·금액·날짜·거리·연비는 **반드시 `f`** 로 — `toLocaleString()`·
    `toFixed()` 로 직접 적으면 그 자리만 한국어 표기·km 로 남는다.
    **저장 단위는 km·L·통화의 최소 단위다.** 변환은 화면이 하고, 서버의 계산·임계값(연비 50km/L·주행거리 상한·
    정비 주기)은 km·L 기준 그대로다. 단위 체계는 네 값(`KM_PER_L`·`L_PER_100KM`·`MPG_US`·`MPG_UK`)이고 거리·부피·연비를
    따로 고르지 않는다. **통화 코드(ISO 4217)는 사용자가 아니라 기록마다** 붙는다 — 사용자에만 두면 설정을 바꾸는 순간
    옛 50,000원이 $500.00 이 된다. 합계는 사용자 통화 기록만 더하고 나머지는 건수로 밝힌다.
    **금액이 빈 기록은 통화와 무관하게 건수에 넣는다** — 통화로만 거르면 설정을 바꾼 뒤 월별·종류별 건수에서 말없이 빠진다.
    소수 자리가 정의되지 않은 코드(XAU·XXX·XDR 등)는 통화로 받지 않는다(`CurrencyCode`, 화면 `money.isMoney`).
    **금액이 비어 있던 기록에 처음 금액을 넣으면 지금 통화**로 바뀐다(`changeCost`·`changeTotalCost`) — 지킬 옛 금액이 없다. 폼도 그 통화로 라벨·환산한다.
    입력칸은 화면 단위(마일·갤런·달러)로 받고 저장 직전에 바꾼다. **손대지 않은 칸은 저장값을 그대로 보낸다** —
    마일로 바꿨다 되돌리면 1km 가 어긋나 아무것도 안 고친 수정이 주행거리를 바꾼다.
    **"오늘"은 사용자 시간대로 계산한다**(`user/UserToday`). 미래 날짜 판정·정비 지남·홈 월별 12칸이 공유한다 —
    한 곳이라도 `LocalDate.now()` 로 남으면 화면마다 오늘이 갈린다. JVM 시간대(`Asia/Seoul`, `OdoLogApplication`)는
    `createdAt` 같은 기록 시각에만 남는다. 바꾸면 저장된 시각의 뜻이 9시간 밀리므로 따로 떼어 결정한다.
18. **계산 결과는 저장하지 않고 읽을 때 계산한다**(연비·단가·구간 거리·다음 정비·지남/곧). 앞 기록이 바뀌면
    뒤 기록의 값이 따라 바뀌기 때문이다. 같은 계산을 두 화면이 쓰면 **한 곳에 둔다** — `fuel/domain/FuelEfficiency`·
    `FuelAnomaly`(둘 다 `FuelSegment` 의 구간 순회를 쓴다 — 구간은 **가득 주유 → 가득 주유**, 사이의 덜 채운 양과 같은 주행거리로 나눠 넣은 양을 합친다. 출발 주행거리의 기록 중 하나라도 가득이면 가득에서 출발하고, 그 주행거리에서 넣은 양은 출발 전의 양이라 구간에 안 넣는다. 목록 행도 같은 구간을 `byClosingRecord` 로 받고, 평균·추이도 이력 전체를 순회한 뒤 최근 기준점 뒤에서 닫힌 구간만 고르고(잘라서 돌면 기준점과 같은 주행거리의 가득 주유를 못 본다), 주유량이 어느 구간에 들어갔는지(`LitersUse`)·가득 주유인데 연비가 빠진 이유(`Gap`)도 같은 순회에서 받는다 — 행의 안내를 화면이 짐작하지 않게), `maintenance/domain/NextService` 를 차량 상세·목록·홈이 공유한다(남은 km·날 `remainingKm`·`remainingDays` 도 — 화면 문구는 웹 `maintenance/components/remainingText`·iOS `Formatter.remaining` 하나. 주행거리 기준의 예상 날짜는 `vehicle/domain/DrivingPace` — 최근 1년 정비·주유의 하루 평균, 30일 미만이면 없음. 판정에는 안 쓴다).
    두 벌이면 한 화면은 지났다 하고 다른 화면은 아무 말도 안 한다. 판정을 화면이 아니라 서버가 하는 이유도 같다.
19. **목록 정렬은 화이트리스트다**(`common/dto/SortGuard`). Spring Data 는 `?sort=owner.password` 처럼 연관을
    타고 들어가는 정렬을 그대로 받는다. 통과하면 같은 방향의 `id` 를 보조 키로 붙인다(동점 페이지 겹침 방지).
    **주유 목록은 sort 를 받지 않는다** — 정렬(`odometer DESC, id DESC`)이 곧 연비 계산의 전제라 서버가 고정한다.
    페이지 크기 상한은 100(`spring.data.web.pageable.max-page-size`).
20. **입력 상한은 "되돌릴 수 없게 망가지는 것"을 막으려고 둔다**(`common/validation/InputLimits`, 프론트 `shared/lib/limits.ts` 와
    같은 숫자 — 의도한 중복). `liftOdometerTo` 가 최댓값을 잡아 두므로 한 번 크게 잘못 넣으면 그 뒤 모든 폼이 그 값을 기준으로 말한다.
    비밀번호는 글자 수가 아니라 **UTF-8 72바이트**(`@MaxBytes`, BCrypt 한계) — 가입·변경·재설정 셋이 같아야 한다.
    **흔한 비밀번호도 그 셋에서 거절한다**(`user/domain/CommonPasswords`, 400 `COMMON_PASSWORD`, BCrypt 전). 목록은 `resources/security/`(SecLists, MIT). 로그인에는 걸지 않는다 — 이미 쓰던 사람이 못 들어온다.
    그래서 진짜 가입을 도는 테스트·스크립트는 `password1234` 를 쓰지 못한다
    금액은 통화와 무관하게 최소 단위 20억(금액 칸이 `INT`). 2자리 고액권은 주 단위로 작아진다(Rp 2천만).

## 디자인 시스템

**`docs/DESIGN.md` 에 있다.** 라이트/다크 모노톤, 색은 역할 토큰으로만, 모든 면은 불투명하고 모서리는 각지게(버튼 6px·카드 8px, 알약 모양 없음), 숫자는 굵은 고정폭, 시스템 폰트와 타입 스케일 토큰,
곡선 하나에 시간으로 위계, "움직일 이유가 있을 때만 움직인다". 화면을 고치기 전에 읽는다.

## 현재 구조

**백엔드·프론트엔드 모두 "기능별(package-by-feature)"로 나눈다.** 기능이 늘어도 한 기능을 고칠 때 그 폴더 하나만 보면
되는 대신, **기능 간 경계를 넘는 import가 드러난다**(`Vehicle`이 `User`를 참조하듯). 그건 숨기지 않는다 — 아래 "의존 방향"이 정한다.

### 저장소 루트

    odolog/
    ├── build.gradle · settings.gradle · gradlew   의존성(springdoc 은 서드파티라 버전을 직접 명시)
    ├── .github/workflows/ci.yml        main 푸시와 PR 마다 백엔드·프론트·E2E. 백엔드 잡은 MariaDB 컨테이너를 띄운다 —
    │                                   H2 로 바꾸면 스키마가 운영과 달라져 검증이 거짓말을 한다. 컨테이너 기본 정렬 규칙(uca1400_ai_ci)은
    │                                   운영과 달라 두 잡이 `odolog_test` 를 unicode_ci 로 바꾼다(VehicleRepositoryTest 가 지킨다)
    ├── .github/workflows/ios.yml       `ios/` 가 바뀐 푸시·PR 에만 iOS 빌드(서명 없이 시뮬레이터용). macOS 실행기는 오래 기다릴 때가 있어 따로 둔다. 실행기는 `xcode-27`(맥과 같은 Xcode — 26.6 은 컴파일러가 죽는다).
    │                                   스킴은 저장소에 있다(`xcshareddata`, 화면 시험이 묶임)
    ├── .github/dependabot.yml          의존성 업데이트 PR(Gradle·npm 매주, Actions 매월). 합칠지는 사람이 정한다
    ├── CLAUDE.md · README.md · HISTORY.md · LICENSE(MIT)
    ├── docs/                           GUIDE · SETUP · TROUBLESHOOTING · DESIGN · QA · DEPLOY · APPSTORE · ESSENTIALS · REVIEW-2026-10-14 (역할은 위 "문서 작성 규칙")
    ├── src/                            백엔드 (Spring Boot)
    ├── frontend/                       프론트엔드 (Vite + React)
    ├── scripts/                        맥에서 돌리는 것 — deploy.sh(테스트·빌드·바뀐 것만 올림·확인·되돌림) · pull-backups.sh · auto-backup.sh(그것을 맥이 매일 저절로. launchd, 저장소 밖에 복사해 돎) · run-local.sh(연습용 DB 로 켜기) · ios-test.sh(시뮬레이터에서 앱을 눌러 봄).
    │                                   server/apply.sh 는 ssh 로 넘겨 서버에서 도는 부분. 서버 주소는 Tailscale 이 알려 주고 저장소에 적지 않는다
    ├── deploy/                         배포 설정 — nginx(사이트·보안 헤더·CSP), systemd, 환경변수 모양, 백업. CSP 의 인라인 스크립트 해시는
    │                                   `frontend/index.html` 과 짝(`frontend/src/csp.test.ts` 가 지킨다). 운영 백엔드는 127.0.0.1 에만 붙는다
    └── ios/                            iOS 앱 (SwiftUI). 아래 "iOS 앱" 참고

### 백엔드 — 기능 하나의 모양

**모든 기능이 같은 모양이다** (2026-10-05, 사용자 결정). 폴더에 파일이 하나뿐이어도 만든다 — 폴더 수를 줄이는 것보다
**어느 기능을 열어도 같은 자리에 같은 것이 있는 것**이 낫다. (10-03 의 "형제가 생겼을 때만 폴더" 기준을 뒤집었다.
기능마다 깊이가 달라 매번 찾아야 했고, 두 번째 파일이 생길 때마다 첫 파일을 옮겨야 했다.)

    <feature>/
    ├── domain/            엔티티 · enum · 값 계산(엔티티가 아닌 계산도 여기 — NextService, FuelEfficiency)
    ├── dto/request/       클라이언트가 보내는 것. 검증 애노테이션은 여기에만
    ├── dto/response/      서버가 돌려주는 것. from() 팩토리
    ├── XxxRepository.java
    ├── XxxService.java
    └── XxxController.java          리포지토리·서비스·컨트롤러는 기능 폴더 바로 아래, 평평하게

조율 층(`garage`·`account`·`summary`)도 같은 틀이고, 엔티티가 없으면 `domain/` 이 없다.
**테스트는 대상과 같은 경로를 따라간다**(`user/UserServiceTest`, `fuel/domain/FuelEfficiencyTest`).

### 백엔드 — 폴더 지도 (`src/main/java/com/odolog/app/`)

    OdoLogApplication.java   컴포넌트 스캔 기점. 앱 시간대 Asia/Seoul 고정(run() 보다 먼저 — 커넥션 풀이 뜰 때 읽는다)
    user/          회원가입(SignUpService — 메일 링크 → 계정)·로그인(LoginService)·프로필·설정 넷(언어·시간대·통화·단위)·비밀번호 변경·재설정·UserToday.
                   이메일 주소 변경(EmailChangeService — 비밀번호 확인 → 새 주소 링크 → 버튼으로 확정).
                   메일 링크 토큰(256비트·SHA-256)은 재설정·가입·주소 변경이 LinkToken 하나를 쓴다
    vehicle/       차량 등록·조회·수정·주행거리·동력(Powertrain — 연료·전기·플러그인)·유종(FuelType — 새 주유 기록의 기본값, 전기차가 되면 비움)·차 종류(BodyType — 직접 고른 것만 저장, null 이면 화면이 모델명으로 짐작)·차 색(이름 열 가지 `color` 또는 직접 고른 `custom_color` #RRGGBB, 둘 중 하나만. 함께 오면 직접 고른 쪽). user 밖의 기능을 모른다. Vehicle 에 @Version(동시 수정 409).
                   공유받은 사람(VehicleMember)도 여기 — 권한 검사(주인만 / 주인 + 공유받은 사람)가 VehicleService 한 곳이라.
                   목록·홈은 공유받은 차까지(findAccessibleBy), 응답에 role·ownerNickname·currency(주인 통화 — 기록이 그 통화로 저장된다)
    maintenance/   정비 이력 · 정비 종류 15종(ServiceType) · 차량별 권장 주기(ServiceInterval) · 다음 정비/지남/곧(NextService) ·
                   사용자가 만든 종류(CustomServiceType, /api/service-types — 이름 + 주기, 모든 차 공통이라 차량별 덮어쓰기 없음. 계정당 200개 = 가져오기가 받는 수).
                   기록은 OTHER + 그 종류를 가리키고, 종류를 지우면 기록은 기타로 남고 이름은 메모로(detachCustomType). 이름이 같은지는 DB 가(409 SERVICE_TYPE_DUPLICATE)
    fuel/          주유·충전 기록(Energy — FUEL 은 liters, ELECTRIC 은 kwh. 만든 뒤 안 바뀜) · 연비·전비(FuelSegment → FuelEfficiency, FuelAnomaly) · 초기화 기준점.
                   유종은 기록마다(안 보내면 null, 충전이면 400), 연비 구간은 유종으로 나누지 않음. 구간·평균·기준점·성립 범위는 에너지마다 따로, 동력이 받는 에너지만 등록(안 보내면 동력의 기본). 요약의 건수·비용·주행은 합계, 충전은 electric 안에
    expense/       기타 지출(보험·세금·주차 등 열 종류, ExpenseCategory). 금액 필수, 통화는 기록마다. 주행거리와 무관
    renewal/       날짜로 돌아오는 일(정기검사·보험 만기·자동차세·기타, RenewalKind). 마감일 + 반복 개월, 했음(complete — 화면이 본 마감일을 받아 다르면 409, 연타가 두 주기를 넘기지 않게)이 원래 날에서
                   개월 배수로 오늘 뒤까지 넘기고 한 번뿐이면 지운다. 마감일 당일은 지남이 아니다. 정비 판정·차량 목록 수와는 따로
    share/         차량 공유 — 초대(주소로 링크, 가입 여부와 무관하게 204, 7일)·수락(로그인 필요, 차량 행 → 초대 행 순으로 잠금)·내보내기·그만두기. 차 한 대 10명.
                   멤버·초대 FK 는 ON DELETE CASCADE 라 차량 삭제·탈퇴가 공유를 모른다. 링크 실패는 404 SHARE_LINK_INVALID(로그인한 채로 열어 401 이면 세션 만료로 읽힘)
    reminder/      주 1회 정비 알림 메일. 매시 5분 예약 작업이 사용자 시간대의 월요일 9시 이후 첫 확인에서 홈 요약(summarize)의 지남·곧만 골라 보낸다.
                   보내기 전 reminder_sent_on 을 UPDATE 로 차지(1 이면 이 실행이 보냄 — 두 번·두 서버 방지). MAIL_USERNAME 이 없으면 예약 작업째 안 뜬다.
                   수신 거부는 로그인 무관(POST /api/reminders/unsubscribe, 없는 토큰도 204). 토큰은 알림 끄기만 하므로 해시하지 않고 껐다 켜도 같다
    photo/         영수증 사진(RecordPhoto, 기록당 3장·계정당 500장·한 장 2MB·JPEG 만. 올릴 때 사용자 행 → 차량 행 순으로 잠금). 정비·주유·지출 기록 셋을 리포지토리로 찾아 소유를 확인해서
                   조율 층과 같은 자리(기록 쪽 기능은 사진을 모른다). 기록이 지워지면 DB 의 ON DELETE CASCADE 가 사진을 지운다.
                   내 차 사진(VehiclePhoto, 한 대에 한 장, 주인만 올림)도 여기. 형식·크기·계정 총량은 둘이 PhotoRules 를 함께 쓴다
    garage/        조율 ⓪ — 차량 목록(지남·곧 수, 리포지토리 주입) · 차량 삭제(정비·주유·지출·일정 → 차량 순서, 서비스 주입) ·
                   다음 정비(예상 날짜에 주유 기록이 필요해 maintenance 밖, 주소는 …/maintenance-records/next-services).
                   URL 은 /api/vehicles 인데 패키지는 garage
    account/       조율 ① — 탈퇴(서비스 주입. 차량 → 만든 정비 종류 → 사용자 순서) · 내보내기(리포지토리) · 가져오기(RestoreKeys 로 중복 판정.
                   만든 종류는 이름으로 맞추고, 같은 이름이 있으면 그 종류와 그 주기를 그대로 쓴다).
                   URL 은 /api/users/me/… 인데 패키지는 account — user 에 두면 순환
    summary/       조율 ② — 연간 리포트 GET /api/vehicles/{id}/reports/annual?year=(AnnualReport*, 주인 + 공유받은 사람)도 여기. 유지비 계산은 둘이 CostBreakdown 을, 거리는 vehicle/domain/AnnualDistance 를 쓴다.
                   홈 요약 GET /api/summary(HomeSummary*). 읽어서 합치기만 해서 리포지토리 주입. 쿼리 6번. 지출은 유지비·월별·종류별·최근 활동에 들어간다.
                   일정(모든 차량, 마감 이른 순 5건)은 다가오는 정비와 따로 싣는다
                   다가오는 정비(모든 차량, 급한 순 5건)는 차량 상세와 같은 NextService — 여유 있는 것만 남은 날 순(홈은 "언제"를 보는 자리)
    common/
      auth/        세션(LoginUser·SessionConst·리졸버) · CSRF(double submit) · 시도 제한 · 세션 끊기 · ClientIp
      config/      WebConfig(리졸버 + CORS 필터) · JpaAuditingConfig · OpenApiConfig · PasswordEncoderConfig(BCrypt 빈 하나) · OdoLogMariaDBDialect(1020 → 409) ·
                   ProdSettingsCheck(prod 필수 설정 여섯이 비었거나 못 푼 `${…}` 면 기동 실패 — 메일 칸은 자리표시자로는 안 막힌다)
      domain/      BaseTimeEntity · PublicId
      dto/         SortGuard · PageGuard(쪽 × 크기가 int 를 넘으면 400) · response/(ErrorResponse · PageResponse)
      exception/   ErrorCode · GlobalExceptionHandler · type/(상태 코드당 예외 하나)
      mail/        MailOutbox(모든 메일이 나가는 문 — 하루 한도) · MailKind · MailSendCount(시간별 수)
      validation/  InputText · InputLimits · MaxBytes · CurrencyCode(ISO 4217 + 옛 기록의 KRW)
      web/         요청마다 도는 필터 — SecurityHeadersFilter · RequestSizeLimitFilter. HealthController(`/api/health`, 밖의 감시용)

`common` 은 기능별로 나누지 않는다. 모든 기능이 쓰는 것이라 어느 기능으로 옮겨도 잘못된 방향의 의존이 생긴다.

**건드리기 전에 알아야 할 자리**(이유가 코드 밖에 있는 것만):

- **필터 순서**: CORS 필터가 맨 앞(CSRF 403 에도 CORS 헤더가 붙어야 브라우저가 "연결 실패"로 읽지 않는다),
  `SecurityHeadersFilter` 가 그 뒤(앞에서 끝나는 413·CSRF 403 에도 헤더가 붙게), `RequestSizeLimitFilter` 가 그 바로 뒤
  (`FormContentFilter` 가 폼 본문을 상한 없이 먼저 읽지 않게). 10MB, 넘으면 413
- **CSRF 는 경로와 무관하게 모든 쓰기 요청을 본다** — 날 URI 로 `/api/` 를 판정하면 `/%61pi/…` 가 통과한다.
  테스트에서는 `odolog.csrf.enabled=false` 로 꺼 둔다(`@WebMvcTest` 가 Filter 빈을 같이 올린다). 필터는 `CsrfTokenFilterTest` 가 직접 본다
- **시도 제한(`LoginAttemptLimiter`)은 인메모리**다. 재시작하면 잊고, 맵이 10만 개를 넘으면 잠기지 않은 키 중 가장 오래 쉰 것부터 버린다.
  한도는 `odolog.rate-limit.max-attempts`(E2E 만 1000 으로 늘린다). 운영 한도로 잠금을 보려면
  `./gradlew bootTestRun --args='--odolog.rate-limit.max-attempts=10'` — 같은 키를 넘기면 `TestOdoLogApplication` 이 기본값을 뺀다
- **새 기록의 번호**(`common/domain/IdempotencyKey`, 헤더 `Idempotency-Key`, 정비·주유·지출의 등록 셋): 답을 못 받아 다시 보낸 요청이 두 건이 되지 않게. 같은 차에 같은 번호가 있으면 저장하지 않고 처음 기록을 201 로 돌려준다(그 사이 고친 값 그대로).
  차량 행을 잠근 **뒤에** 찾아야 겹쳐 온 요청이 앞선 저장을 본다. 안 보내면 확인하지 않는다. 응답·내보내기에 싣지 않는다. 새 기록을 만드는 API 를 더하면 여기도.
  웹은 `useSaveKeys`, iOS 는 `SaveKeys`·`OutboxEntry.id` — **내용이 같을 때만 같은 번호**(고친 뒤에도 같은 번호면 고친 내용이 버려진다)
- **세션은 DB**(Spring Session JDBC, 표는 V3). 쿠키 이름 `JSESSIONID`, 14일 — `timeout` 과 `cookie.max-age` 를 **같이** 늘려야 한다
- **가져오기(`AccountRestoreService`)는 조율 층 규칙의 예외**로 리포지토리에 직접 쓴다 — 기록 2만 건을 한 트랜잭션에 넣는
  일괄 작업이라 건마다 서비스를 거치면 같은 조회가 2만 번 돈다. 대신 등록과 같은 규칙(날짜 범위 `UserToday.rejectOutOfRange`,
  주행거리 올리기, 통화 판정, `InputText.optional`)을 그 안에서 다시 적용한다. **등록 규칙을 바꾸면 여기도 같이 본다.**
  첫 조회가 사용자 행 잠금, 이미 있던 기록과만 **개수로** 비교(파일 안끼리는 비교하지 않음), 정비는 날짜 오름차순으로 넣는다.
  주행거리는 새 차면 파일의 차량 값 그대로(기록보다 작으면 정정한 값), 있던 차면 넣은 기록만 따라 올린다
- **재설정·가입·주소 변경 메일**(`PasswordResetMailer`·`SignUpMailer`·`EmailChangeMailer`): 링크는 프런트 주소(`odolog.app.base-url`). 발송은 커밋 뒤 다른 스레드, SMTP 시간 제한 5초.
  실패 시 `odolog.mail.log-link-on-failure` 가 켜져 있으면 링크를 WARN 으로(`dev` 프로파일과 E2E 만 true — 토큰이 로그에 남으면 안 된다).
  가입·주소 변경 링크 줄에는 (새) 주소가 같이 찍힌다 — **E2E 가 `build/e2e-backend.log` 에서 그 줄을 찾아 가입·주소 변경을 마친다**(`TestOdoLogApplication` 이 로그 파일을 켠다)
- **차량 행 잠금**: 정비·주유의 등록·수정·삭제, 주기 변경, 차량 정보 수정·주행거리 갱신, 차량 삭제가 첫 조회로
  `findOwnedVehicleForUpdate` 를 부른다. 안 잠그면 삭제 중에 들어온 기록 때문에 마지막 차량 DELETE 가 FK 로 500 이다.
  **사용자 행 잠금**(`findByIdForUpdate`): 비밀번호 변경·탈퇴·가져오기의 첫 조회
- **내보내기·가져오기**: 내보내기는 계산값(연비·단가)과 비밀번호 해시를 담지 않고 **차량별 주기는 담는다**(빠지면 복원한 차의
  `지남` 이 기본 주기로 돌아간다). 가져오기는 **사용자 정보를 받지 않는다** — 내 계정에 기록을 더할 뿐이다.
  탈퇴 비밀번호는 URL 이 아니라 본문에(URL 은 로그에 남는다)
- **정비 기록을 읽는 조회는 `customType` 을 같이 읽는다**(`@EntityGraph`) — `open-in-view: false` 라 응답을 만들 때 LAZY 이름을 못 읽고,
  같이 안 읽으면 목록 한 쪽에 종류 수만큼 쿼리가 더 돈다. 만든 종류를 지울 때는 그 행을 잠그고(쓰기), 기록에 붙일 때는 공유 잠금으로 읽는다 —
  지우는 중에 붙은 기록이 FK 로 500 이 되지 않게
- **내 차 사진**(`photo/VehiclePhotoService`): 차량의 `photoId` 는 사진 표의 공개 id 사본이다 — `changePhotoId` 는 이 서비스만 부르고, 사진 행과 **한 트랜잭션·차량 행 잠금 안에서** 같이 바꾼다. 바꾸기는 지우고 새로 넣는다(번호가 달라져야 화면이 옛 사진을 안 씀). 내보내기에 넣지 않는다
- **영수증 사진**(`photo/`): 기록 삭제·차량 삭제·탈퇴는 사진을 부르지 않는다 — 세 기록 FK 가 `ON DELETE CASCADE`(엔티티는 `@OnDelete`)라
  기록을 지우면 DB 가 따라 지운다. 그래서 기록을 JPQL 한 문장으로 지워도 사진이 남지 않는다. 세 칸 중 정확히 하나만 차는 것은 CHECK(`ck_record_photos_one_record`).
  목록 조회는 **내용(`content`, mediumblob)을 읽지 않는 프로젝션**만 쓴다 — 엔티티로 읽으면 장마다 2MB. 올리기는 multipart 가 아니라 본문이 JPEG 바이트 그대로(`image/jpeg`)이고,
  서버는 JPEG 머리(FF D8 FF)만 받는다(화면이 캔버스로 다시 그려 보내서 EXIF 위치 정보도 빠진다). 내용 GET 은 `no-cache` + 공개 id 를 ETag 로 — 볼 때마다 소유를 다시 묻고 같으면 304.
  응답 형식이 JPEG 라 **Accept 가 JSON 만이면 406**(iOS `getImage` 가 `image/jpeg` 를 같이 보낸다). 내보내기·가져오기에는 넣지 않는다
- `PasswordResetTokenRepository` 의 두 삭제는 **`@Modifying` DELETE 한 문장** — 메서드 이름 파생 삭제는 읽은 뒤 한 줄씩 지워
  동시 요청이 같은 행을 지울 때 충돌한다
- **주유 폼의 단가**는 계산용이라 저장하지 않는다(웹 `priceCells.ts`·iOS `PriceCells`, 같은 규칙) — 마지막에 직접 적은 두 칸으로 나머지 한 칸을 채우고, 비운 칸은 되채우지 않는다
- 이미 읽은 `User` 가 있으면 `UserToday.of(User)` — 같은 요청에서 사용자를 두 번 읽지 않게.
  홈 요약·내보내기는 "오늘"·`exportedAt` 을 밖에서 받는다(테스트에서 고정하려고). 홈 요약은 차량 이름을 LAZY 프록시가 아니라
  이미 읽은 목록에서 찾는다
- 테스트 `application.yml` 에 `spring.mail.host` 가 있어야 한다 — 없으면 `JavaMailSender` 빈이 안 생겨 `@SpringBootTest` 가 못 뜬다

### 백엔드 — 리소스와 테스트

    src/main/resources/application.yml       기본 설정 — 프로파일 없이 떠도 운영에 안전한 값. ddl-auto=validate, open-in-view=false,
                                             세션 14일·immediate, 쿠키 secure, 문서·SQL 로그·재설정 링크 로그 끔(ConfigParityTest 가 지킨다)
    src/main/resources/application-dev.yml   SPRING_PROFILES_ACTIVE=dev(IntelliJ). SQL·bind 로깅(이메일·해시까지 찍는다)·문서·
                                             재설정 링크 로그 켬, 쿠키 secure 끔(http)
    src/main/resources/application-prod.yml  SPRING_PROFILES_ACTIVE=prod. 쿠키 secure 를 환경변수와 무관하게 켬.
                                             DB_USERNAME·DB_PASSWORD·MAIL_USERNAME·MAIL_PASSWORD·APP_BASE_URL·CORS_ALLOWED_ORIGINS 가 비면 기동 실패(ProdSettingsCheck).
                                             APP_BASE_URL 은 https:// 로 시작하고 / 로 끝나지 않아야 한다
    src/main/resources/db/migration/         V1 기준점 · V2 정비 종류 CHECK 삭제(표 단위 — 운영에선 효과 없음) · V3 세션 표 ·
                                             V4 정비 종류 CHECK 삭제(컬럼 단위, 실제로 지움) · V5 공개 id 대소문자 구분
                                             (utf8mb4_bin)·만료 토큰 인덱스 · V6 주유 가득 여부(full_tank) · V7 가입 토큰(signup_tokens) · V8 기타 지출(expenses) · V9 차체 색(vehicles.color) · V10 일정(renewals) · V11 만든 정비 종류(custom_service_types, maintenance_records.custom_type_id) · V12 전기차 충전(vehicles.powertrain, fuel_records.energy·kwh) · V13 영수증 사진(record_photos) · V14 주소 변경 토큰(email_change_tokens) · V15 차량 공유(vehicle_members·vehicle_invitations) · V16 알림 메일(users.reminder_email·reminder_token·reminder_sent_on) · V17 캐릭터(users.companion_shape·companion_color) · V18 시간별 메일 수(mail_send_counts) · V19 유종(vehicles.fuel_type, fuel_records.fuel_type) · V20 외부 로그인 연결(social_accounts) · V21 비밀번호를 정했는지(users.password_set) · V22 새 기록의 번호(세 기록 표의 client_key). V23 차 종류(vehicles.body_type) · V24 직접 고른 차 색(vehicles.custom_color) · V25 내 차 사진(vehicle_photos, vehicles.photo_id). 다음은 V26
    src/test/resources/application.yml       odolog_test, create-drop, Flyway 끔(세션 표만 V3 를 sql.init 으로), CSRF 끔

**테스트 설정은 운영 `application.yml` 을 통째로 가린다** — 테스트가 운영 DB 에 붙을 길을 아예 없애려고 일부러 그랬다.
`application-test` 프로파일로 겹쳐 쓰는 방법은 2026-10-05 에 다시 따져 보고 버렸다 — 겹쳐 쓰면 운영 설정이 먼저 읽히고,
테스트 쪽에서 DB 주소 한 줄만 빠져도 테스트(create-drop)가 운영 DB 에 붙는다.
대가로 세션·쿠키·페이지 상한처럼 양쪽이 같아야 하는 키는 두 번 적고 **`ConfigParityTest` 가 같은지 본다.**

테스트 종류 (`./gradlew test`, 1101개):

- Mockito 단위 테스트 · `@WebMvcTest`(서비스는 `@MockitoBean`) · `@DataJpaTest`(`@Import(JpaAuditingConfig.class)`)
- **`@SpringBootTest` 스물** — Mockito 는 스프링 프록시를 안 거치므로 `@Transactional` 이 적용되지 않고, `@WebMvcTest` 는
  진짜 서비스가 돌지 않는다. 트랜잭션·잠금·FK·데드락·마이그레이션은 이것들만 본다. 잠금 테스트들은 **잠금을 빼고 돌려
  실패하는 것까지 확인**하고 넣었다. **세션 쿠키를 보는 `LoginSessionFlowTest` 는 실제 포트로 띄운다**(`RANDOM_PORT`) —
  웹 서버 없이 뜨면 `server.servlet.session.cookie.*` 가 세션 쿠키에 안 붙어 이름이 `SESSION` 이 된다(운영은 붙는다)
- **`ApiAccessTest`**(루트) 가 모든 API 의 문단속을 본다 — 로그인 없이 여는 것은 `PUBLIC`, 차량 아래의 것은 `VEHICLE_APIS`(남이면 차량 404), 주인만의 것은 `OWNER_ONLY`. API 를 더하면 이 목록에 넣어야 통과한다.
  기록 표에 칸을 더하면 `AccountExportRestoreRoundTripTest` 가 백업에 넣었는지 묻는다
- 화면 파일을 읽는 동기화 테스트 둘 — `ErrorCodeSyncTest`(오류 코드)·`CurrencyMinorUnitsSyncTest`(서버가 받는 통화마다 화면
  `money.ts`·iOS `Units.swift` 의 소수 자리가 JDK 와 같은지). 세 화면 파일은 `build.gradle` 에 테스트 입력으로 등록돼 화면만 고쳐도 다시 돈다
- 루트의 `FlywayMigrationTest`(전용 스키마 `odolog_migration_test` — 빈 스키마·운영 경로 + `SchemaDrift` 대조와 일부러 어긋낸 아홉 경우) ·
  `ConfigParityTest` · `DependencyDirectionTest` · `TestOdoLogApplication`(E2E 용 백엔드)

### 프론트엔드 — 폴더 지도 (`frontend/src/`)

프론트는 **"폴더는 형제가 생겼을 때, 또는 소유자가 다를 때만"** 기준을 그대로 쓴다(백엔드만 10-05 에 바꿨다).
화면이 여럿인 기능은 `pages/`, 하나면 기능 폴더 바로 아래(`account/ProfilePage.tsx`).
기능 폴더는 `api/`(`endpoints.ts` + 그 기능의 DTO `types.ts`)와 `pages/` 또는 `components/`(다른 화면에 얹히는 조각)로 나뉜다.

    main.tsx        진입점. ThemeProvider > QueryClientProvider > BrowserRouter > AuthProvider > I18nProvider > App
    index.css       디자인 토큰 전부(docs/DESIGN.md). 테스트 파일은 @source not 으로 Tailwind 스캔에서 뺀다
    app/            조립층 — 주소 24개(App), HomePage(비로그인 랜딩 / 0대 등록 권유 / 대시보드 갈림), LandingPage,
                    LegalPage, ProtectedRoute, ScreenErrorBoundary(화면 조각을 못 받으면 본문만 안내), I18nProvider·CompanionLookProvider(사용자를 알아야 해서 여기),
                    landingPaths(소개 화면의 언어별 주소), NotFoundPage, usePageHead(문서 제목·canonical·hreflang·noindex), layout/(Header·Footer·AuthLayout·LanguageMenu)
    features/
      auth/         로그인·가입(주소 → 메일 링크 → /signup/complete)·재설정·주소 변경 확정(/email-change/confirm, 로그인 무관)·알림 메일 끄기(/reminders/unsubscribe, 로그인 무관, 버튼을 눌러야)·외부 로그인 가입(/signup/kakao·google, 닉네임만) 화면, 카카오·구글 버튼(`SocialLoginButtons` — 서버에 키가 없는 곳은 안 그림. 한국어만 카카오가 위. 돌아갈 자리는 `socialReturn` 이 sessionStorage 에), AuthContext(세션 복구·로그인·가입 완료·로그아웃·탈퇴·401)
      account/      프로필 화면(/me)과 그 구역 — 계정·이메일 주소·비밀번호·카카오와 구글 연결(`SocialSection`, 서버에 키가 있을 때만)·홈 화면 설치(설치할 길이 있을 때만)·언어/단위·알림 메일(고르는 즉시 저장)·화면·캐릭터·내 정비 종류(maintenance 의 CustomServiceTypes)·내보내기/가져오기·탈퇴
      vehicles/     목록·등록·상세. 상세가 정비·주유·지출·일정·공유 카드를 얹는다. OdometerHero·OdometerForm·VehicleInfoForm·GettingStartedCard
      maintenance/  정비 이력 목록·폼·빠른 정비·다음 정비 카드·주행선·내 정비 종류(자기 라우트 없음). 종류 선택값은 `ServiceType | 'custom:공개 id'`(`serviceTypeName.ts`)
      fuel/         주유·충전 목록·폼·연비/전비 카드(자기 라우트 없음). sort 를 보내지 않는다. 동력은 vehicles 를 import 하지 않으려고 `VehiclePowertrain` 을 따로 둔다
      expenses/     기타 지출 목록·폼(자기 라우트 없음). 차량 상세의 내 기록 맨 아래
      renewals/     날짜로 돌아오는 일 카드·폼(자기 라우트 없음). 차량 상세의 `일정` 묶음. 마감일 칸만 앞날을 받는다(`DateInput yearsAhead`)
      shares/       차량 공유. 주인의 `ShareCard`·공유받은 차의 `MemberNotice`(삭제 자리에 그만두기)·수락 화면(`/vehicle-invitations/accept`, 보호 라우트).
                    공유받은 차(`vehicle.role === 'MEMBER'`)에서는 차량 정보 카드·주기 버튼·삭제를 빼고, 세 기록 폼은 `vehicle.currency`(주인 통화)로 금액을 받는다
      photos/       영수증 사진(자기 라우트 없음). 기록 수정 폼에 얹는 `RecordPhotos`(고르면 바로 캔버스로 JPEG 로 다시 그려 올림)·행의 `PhotoBadge`. 내 차 사진(`vehicles/components/VehiclePicture`)도 `resizePhoto` 를 쓴다.
                    차량의 사진 목록 하나(`queryKeys.photos`)를 세 카드가 나눠 쓰고, 기록을 지우면 `invalidateAfter*` 가 그 목록도 다시 읽는다. 크게 보기는 Blob URL 새 탭(data: 는 크롬이 막는다)
      summary/      홈 대시보드(Dashboard)·차트(HomeCharts). GET /api/summary 한 번 — 계산은 서버가 한다
      reports/      연간 리포트 화면(/vehicles/:id/report?year=)과 차량 상세의 카드. PDF 는 라이브러리 없이 브라우저 인쇄(index.css 의 @media print, 다크 토큰은 @media screen 안에만).
                    기록이 바뀌면 `invalidateAfter*` 가 리포트도 다시 읽는다. 인쇄하는 동안만 문서 제목을 바꾼다(PDF 파일 이름)
    shared/
      api/          client(fetch 래퍼·ApiError·401 전역 처리) · types(PageResponse·ErrorResponse·ERROR_CODES) ·
                    queryClient · queryKeys
      i18n/         사전 네 벌(messages/ko·en·ja·zh — ko 가 Messages 타입이라 모양이 다르면 컴파일 실패) · languages(언어 표) · useI18n · errorMessage
      lib/          units·money·format·preferences·odometer·limits · renderWithProviders(테스트) · hooks/
      theme/        라이트/다크/시스템. ui 와 같은 층이라 ThemeToggle 은 Button 대신 평범한 <button>
      ui/           cn.ts(프로젝트 cn — docs/DESIGN.md) · base/(shadcn 자리) · form/ · layout/(Page·Section) · state · pagination · mark ·
                    dialog/(앱 안 확인·알림 창 — `window.confirm`·`alert` 대신 `useDialog()`)
    dependency-direction.test.ts · csp.test.ts(배포 nginx 의 CSP 해시가 index.html 과 같은지)

**건드리기 전에 알아야 할 자리**:

- **조회 캐시**: 차량 상세는 TanStack Query 를 쓴다. 키는 전부 `shared/api/queryKeys.ts` 의 `['vehicles', id, …]` 아래이고,
  저장·삭제 뒤에는 `invalidateAfterMaintenance` / `invalidateAfterFuel` 이 다시 읽을 것을 한 곳에서 정한다
  (주유가 주행거리를 올리면 지남 판정도 바뀌어 다음 정비까지). 기능끼리 import 하지 않으려고 shared 에 둔다.
  **재조회를 위해 `key` 를 바꿔 컴포넌트를 다시 만들지 않는다** — 다시 만들면 로딩이 다시 뜨고 열어 둔 폼과 쪽이 사라진다.
  다시 읽는 동안 카드는 옛 내용을 보여 주고, 스켈레톤은 처음 열 때만이다.
- **로그인·로그아웃·탈퇴·401 마다 `queryClient.clear()`** — 안 비우면 다른 계정으로 로그인했을 때 앞 계정의 차량이 캐시에서 보인다.
  E2E(`core-flow.spec.ts`)가 지킨다(clear 를 빼면 실패하는 것을 확인했다).
  **화면 밖에서 차량 데이터가 바뀌는 곳은 캐시를 버린다**(`removeQueries`) — 가져오기·언어/단위/통화/시간대 저장은
  `queryKeys.allVehicles()`, 차량 삭제는 그 차량. 무효화(`invalidate`)가 아니라 버리는 이유: 다시 열 때 옛 값이 먼저 보이고
  주행거리가 옛 값에서 굴러 오른다
- **`key` 는 "다른 것을 고치게 됐다"는 뜻일 때만 쓴다.** 수정 폼은 기록 id 로 key 를 준다 — 없으면 열린 폼의 입력이 다른 행에
  덮어써진다. `OdometerForm` 은 주행거리 값으로 key 를 준다 — 값이 바뀌면 입력칸을 새 값으로 되돌린다.
- **차량 상세 본문은 `새 기록 적기` → `자동 계산`(다음 정비·연비) → `일정` → `내 기록`(정비 이력·주유 기록·기타 지출)** 묶음이다. 맨 위 버튼 셋은 세 기록 카드가
  `ref` 로 여는 `RecordListHandle.openNew` 를 부른다(다른 기록을 고치는 중이면 그 폼을 지키고 열지 않음) — 폼은 카드 안 하나뿐이다.
  주인만의 `차량 정보`·`함께 쓰기` 카드는 두 열(lg)이면 왼쪽 열, 한 열이면 기록 아래·삭제 바로 위다. CSS 로 숨기지 않고 `useMediaQuery` 로 한 곳에만 그린다(두 번 그리면 입력칸 id 가 겹친다)
- **정비 목록의 쪽·종류 필터는 `VehicleDetailPage` 가 들고 있다.** 빠른 정비로 목록 밖에서 기록이 생기면 1쪽·전체 종류로
  되돌리되 열어 둔 수정 폼은 남긴다
- 홈·차량 목록도 TanStack Query(`queryKeys.summary`·`vehicleList`, `gcTime: 0` — 다른 화면에서 바뀐 기록이 옛 숫자로 먼저 보이지 않게).
  목록 두 카드의 공통 상태(폼 열림·동작 실패·삭제 중인 행)는 `useRecordList`, 범위 밖 페이지 복귀는 `usePageInRange`.
  쪽 이동 조회가 실패해도 받아 둔 쪽과 페이지 이동을 남기는 것은 `useShownPage`(목록 셋 공용) — `keepPreviousData` 는 받는 동안만 앞 쪽을 준다.
  정비 목록은 직전 목록을 **같은 종류 필터일 때만** 유지한다(`placeholderData` 함수) — 필터를 바꾸는 동안 앞 필터의 행이 새 필터 이름 아래 보이지 않게
  `useRecordList` 는 지운 행의 수정 폼만 닫는다 — 작성 중인 새 기록 폼은 삭제·쪽 넘김에도 남는다. 지운 행은 재조회가 실패해도 `visible()` 로 화면에서 뺀다(받아 둔 쪽에 남아 있어서).
  고친 행이 정렬 자리가 바뀌어 다시 읽은 쪽에 없으면 `movedAway()` 로 다른 쪽으로 옮겨졌다고 알린다(어느 쪽인지는 서버에 묻지 않는다).
  폼이 닫혀 포커스가 body 로 떨어지면 `useFocusReturn` 이 연 버튼(사라졌으면 추가 버튼)으로 되돌린다 — 탈퇴 폼도 같다
- 정비·주유·지출 목록은 최근 3건으로 접혀 시작한다(`useFoldedRows` + `FoldButton`). 저장할 때 `fold.watch` 를 불러야 접힌 쪽에 들어간 새 기록이 펼쳐 보인다. 첫 기록 판정처럼 순번이 필요한 계산은 접기 전 전체 행으로
- 차량 상세는 `VehicleDetailByKey`(`App.tsx`)가 주소의 차량 id 로 key 를 준다 — 페이드용 key 에 기대지 않는다
- 문장 속 개수는 `f.count(n)` 으로 넘긴다(`{ n, text }`). 사전은 `text` 를 찍고 영어는 `n` 으로 단·복수를 고른다 — 숫자를 그대로 넣으면 쉼표가 빠진다
- 통화 소수 자리는 `money.ts` 의 ISO 4217 표다. 브라우저 ICU 에 묻지 않는다(크롬은 IDR·HUF 를 0 으로 봐 같은 저장값이 100배로 갈렸다)
- `date-input` 은 터치(`pointer: coarse`)면 3D 휠(`wheel-picker`, beUI 를 옮겨 고침), 아니면 네이티브 date 칸 + 같은 휠을 여는 버튼. 둘 다 오늘에서 끊는다 — 단 처음 받은 날짜가 더 늦으면 그날까지(시간대를 서쪽으로 바꾸면 저장된 오늘이 '내일'이라 안 고친 수정이 막힌다).
  휠 옵션은 탭으로도 고르고 칸은 `aria-activedescendant` 로 지금 값을 가리킨다 — 스크롤만 되면 화면 낭독기로는 못 고른다
- **정비·주유 폼의 주행거리 판정 기준은 지금 차량 값을 따라간다.** 열어 둔 사이 다른 카드가 값을 올리면, 등록 폼의 손대지 않은 칸도
  새 값으로 바뀐다(칸과 보내는 km 를 같이 — "보이는 값 = 보내는 값"). 직접 적은 값은 그대로
- **홈(`/`)도 `sessionEnded` 를 본다** — 끊긴 세션이면 소개 화면 대신 보호 라우트와 같은 안내로 로그인 화면. 401 처리기는 이미 로그아웃한 뒤면 무시한다
- 내보내기는 받은 JSON 을 **Blob 으로 만들어** 내려준다 — `<a href>` 로 바로 받으면 세션·CSRF 헤더가 빠진다
- 가입 때 서버가 모르는 시간대(`Etc/Unknown` 등)는 거절하지 않고 기본값으로 시작한다(`User.startWithTimeZone`) — 가입 화면에 고칠 칸이 없다. 내 정보의 수정은 400
- 가입 때의 지역 추정(`shared/lib/preferences`)은 태그에 **적힌** 지역으로만 — `maximize()` 는 `en` → `US` 라 영국 사용자도 달러로 시작한다
- 빠른 정비(`QuickServiceForm`)는 저장한 줄을 바로 '모름' 으로 되돌린다 — 중간 실패 뒤 다시 저장해도 두 번 넣지 않게
- `renderWithProviders`(`shared/lib`)는 테스트 전용 도우미다. 화면 코드에서 import 하지 않는다
- shadcn 설정: `components.json` 의 `aliases.ui` 가 `@/shared/ui/base`, `aliases.utils` 가 `@/shared/ui/cn` 을 가리킨다 —
  안 바꾸면 다음 `shadcn add` 가 base/ 밖에 파일을 만들거나 기본 `cn` 을 쓴다. `tsconfig.json` 의 `paths` 도 shadcn CLI 가 읽는다
- vitest 설정은 `vite.config.ts` 안에 둔다(별도 파일이면 `@` 별칭이 두 곳으로 갈린다). `test.css.include` 가 `index.css` 를 원문으로 넘긴다 — 빼면 `paint.test.ts`(차 색 견본의 iOS 일치)가 빈 문자열을 읽는다.
  시험 때만 `server.fs.allow` 를 저장소 루트로 넓힌다 — 변환 캐시가 있으면 import 검사를 건너뛰어 `ios/`·`deploy/` 를 `?raw` 로 읽는 시험이 `Denied ID` 로 실패한다
- **주행선**(`maintenance/components/DistanceRoad`)은 차량 상세 맨 위에서 다음 정비를 주행거리 자리에 세운다. `NextServiceCard` 와 같은 조회(`queryKeys.nextServices`)라 요청이 늘지 않는다. 배치는 `roadLayout.ts`, 규칙은 docs/DESIGN.md 8-1. 홈(`summary/components/GarageRoads`)은 홈 요약의 `vehicles[].nextServices` 로 같은 `Road` 를 그린다. iOS 는 `Features/Maintenance/DistanceRoad`·`RoadLayout`(웹의 사본) — 배치를 바꾸면 둘 다
- **캐릭터**(`shared/ui/companion`)는 `bot-avatars`(MIT, 0.x 라 **버전 고정**)를 지연 조각으로 받는다(gzip 54kB, 첫 번들에 넣지 않음). 못 받으면 캐릭터만 빠진다.
  **화면에 보이는 동안 GPU 를 쓴다** — 초당 60번까지로 막고(30번은 끊겨 보인다. `vite.config.ts` 의 `limitCompanionFrames` 가 라이브러리의 `requestAnimationFrame` 을 가림), 8초 동안 아무도 안 만지면 멈추고(`useIdle`), 150px 보다 크면 0.6배로 그려 늘린다. 크기를 키우면 다시 잰다.
  라이선스 문구는 `public/third-party-licenses.txt` — 버전을 올리면 같이. jsdom 은 캔버스를 못 그려 화면 시험은 `Companion` 을 대역으로 바꾼다. iOS 는 같은 원본의 키트를 **소스째**(`ios/Packages/BotAvatarsKit`, 로컬 패키지, 고치지 않음) 둔다 — 원격이면 저장소 280MB 를 받고 `main` 을 따라간다.
  모양·색은 계정에 저장(`CompanionShape`·`CompanionColor`, `PATCH /api/users/me`). 값을 더하면 백엔드 enum·웹 `shared/ui/companion-look.ts`·iOS `Shared/Design/Companion`·사전 네 벌을 같이. 기능은 사용자를 모르므로 `app/CompanionLookProvider` 가 context 로 넣어 준다. 모자·안경은 iOS 키트에 없어 넣지 않는다.
  고르는 칸은 내 정보와 소개 화면이 `shared/ui/companion-picker` 를 함께 쓴다. 로그인 전에 고른 것은 `localStorage` 의 `odolog-companion` 에 두었다가 가입 완료 요청(`SignUpRequest`)에 싣고 지운다
  홈에서는 가장 급한 정비 하나를 말하고 그 종류로 폼을 여는 버튼을 낸다. 고른 종류는 웹이 `Link` 의 state(`shared/lib/newMaintenance`), iOS 가 `AppRouter.ServicePreset` 으로 넘긴다 — **주소에 싣지 않는다**(만든 종류의 이름이 접속 기록에 남는다). 만든 종류는 id 가 아니라 이름으로 와서 폼이 목록을 받은 뒤 찾는다.
  홈의 "방금 적고 왔다" 는 `queryKeys.seenRecordCount`(지난번 홈의 기록 수)와 비교해 안다. 규칙은 docs/DESIGN.md 8-2
- **차 그림**(`features/vehicles/components/CarStage` + `car/`)은 외부 라이브러리·3D 파일 없이 직접 그린다(WebGL2, 지연 조각 gzip 9kB). 차량 상세 맨 위와 등록 폼에만.
  치수는 `carShapes.ts`(종류마다 한 묶음, m 단위), 그물은 `carMesh.ts`, 램프·문 틈·유리는 `carShader.ts` 가 자리로 계산해 그린다. **셰이더 문자열 안에 주석을 적지 않는다** — 배포본에 그대로 나간다.
  **바뀔 때만 한 번 그린다**(끌기·화살표·색·크기). 캐릭터처럼 쉬지 않고 그리게 하지 않는다. WebGL2 가 없으면 자리째 사라진다. 떠날 때 GPU 자리를 돌려주므로 캔버스는 붙을 때마다 새로 만든다.
  종류는 `bodyTypeOf`(고른 값 > `bodyType.ts` 의 모델명 짐작 > 없음). 짐작은 저장하지 않는다(규칙 18). 이름 목록은 `bodyTypeModels.ts`(국산·해외 3,200개쯤, 네 언어 표기) — 이름만 쉼표로 적으면 되고 **가장 긴 이름이 이겨** 순서는 상관없다. 숫자뿐인 이름은 제조사를 붙여 적는다(`푸조 308`). 이름마다 제 종류로 나오는지와 두 종류에 겹치지 않는지는 시험이 본다. 특정 회사 차를 본뜨지 않는다(2026-12-26, 사용자가 제네시스 닮은 시안을 물림).
  **치수·이름 목록·셰이더를 고치면 `frontend` 에서 `node tools/ios-car.mjs`** — iOS 의 `Resources/car.json` 을 다시 뽑는다. 안 하면 `iosCar.test.ts` 가 실패한다. `carMesh.ts`·`carRenderer.ts`(그물·카메라)와 `bodyType.ts`(찾는 순서)는 iOS 에 사본이 있어 손으로 같이 고친다
- 차 색은 목록·고르는 칸의 견본(`PaintChip`)과 차 그림의 차체뿐이다. 응답의 두 칸(`color`·`customColor`)은 웹 `paintOf`·iOS `VehicleResponse.paint` 로 한 값으로 읽는다 — `color` 만 보면 직접 고른 색이 빠진다. 값은 `index.css` 의 `--swatch-*`, iOS `Tokens.swift` 와 같은지 `paint.test.ts` 가 본다
- **검색 노출**: 문서 제목·설명·`canonical`·`hreflang`·`noindex` 는 `app/usePageHead` 하나가 정한다. 검색에 올릴 화면을 더하면 `INDEXED_PATHS`·`public/sitemap.xml`·`tools/prerender.mjs`·nginx 를 같이.
  - **공개 화면은 빌드가 본문까지 그려 둔다**(`tools/prerender.mjs`, `npm run build` 끝에서 jsdom 으로). `index.html`(한국어 소개)·`en`·`ja`·`zh`·`privacy`·`terms`.html, 나머지 화면은 빈 껍데기 `app.html`.
    `style` 속성은 지운다(운영 CSP 가 막음) — 자리를 잡는 크기는 클래스로 준다. 이어받는 첫 그림에서 본문이 비면 안 된다(`isPrerendered`, `main.tsx` 가 사전을 먼저 받음)
  - **소개 화면은 주소가 언어다**(`/`·`/en`·`/ja`·`/zh`, `app/landingPaths`). `/` 를 영어 브라우저가 직접 열어도 화면은 옮기지 않는다 — 구글 로봇이 영어 브라우저로 와서 한국어를 못 읽게 된다. 사람은 nginx 가 `Accept-Language` 로 보낸다(로봇은 안 보냄). 언어 쿠키는 두지 않는다(방침에 쿠키는 둘뿐).
  - **안내 글**(`app/guide`, `/guide/…` 셋)은 한국어뿐이라 문구를 사전이 아니라 `content.ts` 에 둔다(규칙 17 의 예외). 교체 주기표는 `ServiceType` 의 기본값과 같아야 한다(`guide.test`). 확인하지 않은 수치·제조사 이야기는 적지 않는다.
  - 앱의 라우트를 더하면 `deploy/nginx/odolog.conf` 의 목록에도 더한다. 안 더하면 그 화면이 404 다(`deployRoutes.test.ts` 가 본다).
  - `index.html` 의 제목·설명·`og:` 는 한국어 사전의 `app` 과 같아야 한다(`usePageHead.test`). 공유 그림 `public/og.png` 는 `node tools/og-image.mjs` 로 만든다
- **배포본에는 주석이 나가지 않는다**: `vite.config.ts` 의 `stripShippedComments` 가 `index.html`·`sw.js`·`robots.txt`·`favicon.svg` 에서 지운다(JS·CSS 는 압축이, 소스맵은 만들지 않음).
  `index.html` 의 인라인 스크립트는 안 건드리므로 **설명은 `<script>` 밖에** 적는다. `public/` 에 주석 있는 텍스트 파일을 더하면 그 목록에도 넣는다. 스크립트를 고치면 nginx 의 CSP 해시가 바뀌어 서버의 헤더 파일도 올려야 한다
- 컴포넌트와 값을 한 파일에서 내보내면 핫 리로드가 깨진다 — 그래서 `AuthContext.ts`·`control.ts`·`field-context.ts`·`niceMax.ts` 가 따로 있다
- **화면 언어는 계정 설정 > 로그인 전에 고른 언어(`'odolog-language'`) > 브라우저 추정** 순이다(`I18nProvider`). 헤더의 `LanguageMenu`(지구본)는
  로그인 전후 같은 자리다 — 전에는 브라우저에, 뒤에는 `PATCH /api/users/me` 로 계정에 저장(내 정보의 설정 저장과 같이 차량 캐시를 버린다).
  메뉴의 언어 이름은 각자 자기 글자(`languages`), 이름표(`header.language`)는 두 언어를 함께 — 지금 언어를 못 읽는 사람용. 고를 수 있는 언어 목록은 `shared/i18n/languages.ts` 하나다.
  **언어마다 다른 것(lang 태그·로케일·사전·기본 통화·단위)은 `LANGUAGE_INFO` 표 하나에 있다.** 언어를 더하면 이 표, `preferences.ts` 의 `LANGUAGE_CODES`,
  백엔드 `Language`(값만 — varchar 라 마이그레이션 없음)와 두 메일러의 `switch`(빠지면 컴파일이 깨진다)를 같이 고친다.
  **한국어·영어만 첫 번들**이고 일본어·중국어 사전은 고를 때 받는다(받는 동안은 앞 언어 그대로, 못 받으면 영어).
  한자 글꼴은 문서 언어(`<html lang>`)를 따라 `index.css` 의 `--font-stack` 이 바꾼다 — 안 바꾸면 일본어·중국어 한자가 한국식 글자 모양으로 나온다
  `RegionForm` 은 헤더에서 바뀐 언어를 따라간다(안 따라가면 다음 저장이 옛 언어로 되돌린다) 로그인하면 계정 언어를 그 키에 기억한다 — 로그아웃해도 언어가 안 바뀌게.
  가입 화면·링크 화면은 이 언어를 가입 메일과 계정 설정으로 보낸다
- `index.html` 의 테마 스크립트와 `ThemeContext.ts` 가 `'odolog-theme'` 를, `index.css`·`index.html`·`ThemeProvider.tsx` 가
  다크 배경색을 중복으로 가진다. `public/manifest.webmanifest` 도 다크 배경(설치 앱의 시작 화면)과 라이트 바닥색(`theme_color`)을 가진다 —
  매니페스트는 정적이라 테마를 따라가지 못하고, 열린 뒤에는 `theme-color` 메타가 덮는다. **한쪽만 고치면 안 된다**(docs/DESIGN.md)
- **PWA**(홈 화면 설치): `public/manifest.webmanifest` + `public/sw.js` + `shared/lib/install.ts`. 워커는 **앱 껍데기만** 캐시한다 —
  화면 이동은 늘 네트워크 먼저(연결이 없을 때만 깔 때 받아 둔 `app.html`), `/assets/` 는 캐시 먼저(이름에 내용 해시), **API 는 손대지 않는다**
  (같은 출처 `/api/` 도) — 앞 계정의 기록이 캐시에서 나오면 안 된다. 캐시 이름의 빌드 표시는 `vite.config.ts` 의 `serviceWorkerBuildStamp` 가
  빌드마다 찍어, 새 빌드면 새 워커가 옛 캐시를 지운다. **워커 등록은 빌드에서만**(`import.meta.env.PROD`) — 개발 서버·E2E 는 워커 없이 돈다.
  설치 제안(`beforeinstallprompt`)은 첫 화면보다 먼저 올 수 있어 `main.tsx` 가 그리기 전에 받아 두고, 내 정보의 `홈 화면에 추가` 구역은
  설치할 길이 있을 때만 보인다(크로미움은 설치 버튼, iOS 사파리는 공유 메뉴 안내). 워커 시험(`shared/lib/serviceWorker.test.ts`)은
  `public/` 에 두면 빌드 결과에 복사되어 `src/` 에 있다. 아이콘 PNG(`public/icons/`)는 iOS 앱 아이콘을 `sips` 로 줄인 것 — 아이콘을 다시 만들면 같이

**서버·웹·iOS 가 따로 가진 같은 값**(종류 목록·입력 상한·환산 숫자·오류 코드, iOS 문구의 네 언어)은 `app/platformSync.test.ts` 가 대조한다 — 한쪽만 고치면 실패한다.

테스트: **대상 파일 옆에 둔다**(`format.ts` 옆 `format.test.ts`). `npm run test` 932개(파일 112개) — 순수 함수, 사전 누락,
의존 방향, `cn` 토큰 인식, 그리고 `renderWithProviders` 로 그려 보는 `MaintenanceSection`·`MaintenanceForm`·`FuelSection`·`FuelForm`·`GettingStartedCard`·`DateInput`(드럼 휠)·`ResetPasswordPage`·`SignUpCompletePage`·`EmailChangeConfirmPage`·`OdometerForm`·`MonthlyCostChart`·`ScreenErrorBoundary`·`DialogProvider`, 화면 단위로 로그인·가입·재설정 요청·내 정보 폼·카드(언어/단위·알림 메일·내보내기·설치)·공유 셋·차량 목록·등록·정보 폼·차량 상세(주인/공유받은 사람)·보호 라우트·홈 갈림·홈 대시보드·헤더,
카드 단위로 다음 정비·연비/전비·일정·지출·내 정비 종류, 그리고 `AuthProvider`(세션 복구·401·늦게 온 응답)·테마·사진 다시 그리기·차 색 견본·주행선·차 그림(그물·모델명 짐작·정리)·약관 화면, 사전 네 벌의 문장 함수를 전부 불러 보는 `messages.test.ts`(빈칸·undefined 가 섞이면 실패).
API 래퍼(`endpoints.ts`)·소개·약관 화면은 vitest 가 아니라 E2E 가 본다.
`beforeEach(() => mock.mockReset())` 처럼 값을 돌려주는 화살표를 쓰지 않는다 — vitest 가 돌려받은 함수를 뒷정리로 불러 모의 함수가 한 번 더 돈다(중괄호로 감싼다).
확인 창이 뜨는 시험은 `answerDialog('삭제')` 로 버튼을 누른다(`renderWithProviders` 옆). E2E 는 `errorGuard` 가 확인 창의 맨 끝 버튼을 자동으로 누르고, 문구를 보는 시험만 `answerDialogsByHand` 로 끈다
실제 브라우저 E2E 는 `frontend/e2e`(`npm run e2e`, 43개, Playwright) — 이미 떠 있는 서버를 재사용하지 않는다(평소 서버는 개발 DB 라서).
콘솔 오류가 하나라도 나면 실패한다.

### iOS 앱 (`ios/`)

웹과 **같은 API·같은 세션 쿠키**를 쓰는 두 번째 클라이언트다(2026-12-14 시작). 앱 전용 인증(JWT 등)을 따로 두지 않는다 —
로그인 경로가 둘이면 시도 제한·세션 끊기 규칙을 두 벌로 맞춰야 한다.

- Swift 6 / SwiftUI, **iOS 26+**(시스템 Liquid Glass 를 조건 없이 — 2026-12-15 사용자 결정), 기본 격리 `MainActor`, 외부 라이브러리는 캐릭터(`Packages/BotAvatarsKit`) 하나뿐(차트는 Swift Charts). 프로젝트는 폴더 동기화 그룹이라 `OdoLog/` 에 파일을 두면 저절로 빌드에 들어간다
- 폴더는 프론트를 따른다(앱 타깃 `OdoLog/` 안): `App/`(탭·링크·라우터) · `Features/<기능>/`(`XxxAPI.swift` = DTO + 엔드포인트, 나머지는 화면) · `Shared/`(`API` · `Format`(단위·통화·날짜 = 웹 `units.ts`·`money.ts`·`limits.ts` 의 사본) · `UI` · `Design`). `APIClient` 가 웹의 `client.ts` 자리
- **디자인은 웹 `docs/DESIGN.md` 를 따른다**(`Shared/Design/`). 색은 `Odo.*` 역할 토큰만(웹 `index.css` 와 같은 값 — 웹 토큰을 바꾸면 `Tokens.swift` 도 같이),
  글자는 `.type(.body)` 같은 타입 스케일(iOS 글자 크기 단계에 얹어 큰 글자를 따른다), 화면 머리말은 `Screen`(웹 `Page`), 콘텐츠는 `Card`, 버튼은 `.primary`(화면당 하나)·`.glass`·`.ghost`.
  **차체 색**(`CarPaint`)은 차를 구분하는 견본(`PaintChip`)으로만 — 화면 바탕에 쓰지 않는다.
  **탭 바 위 `새 기록 적기`**(`App/RecordAccessory`, `tabViewBottomAccessory`)는 `QuickActions.shared.vehicles`(마지막 홈 요약의 차량, 받기 전은 nil)로 메뉴를 만들고 빠른 동작과 같은 `openVehicle(…, newRecord:)` 로 연다.
  유리 버튼(`.glass`)의 누름 반응은 시스템 유리(`interactive`)가 한다 — `PressEffect` 를 겹치지 않는다
  지남·곧은 색이 아니라 `Tag`(테두리 대비). 시스템 색(`.red`·`.orange`·`.blue`)을 화면에 쓰지 않는다 — 빨강은 `Odo.destructive`(실패)뿐.
  긴 목록·설정 폼은 iOS 동작(밀어서 삭제·피커)을 지키려고 `OdoList`·`OdoForm`(시스템 List·Form 에 토큰 면만). 날짜는 숫자 표기(`2026. 12. 1.`)
- **DTO 는 `nonisolated struct`** — 차량 상세가 여섯 조회를 `async let` 으로 함께 해서, 기본 격리(MainActor)면 해독을 못 한다
- **시스템이 부르는 클로저를 만드는 함수는 `nonisolated`** — `UIColor { traits in … }` 처럼 UIKit·SwiftUI 에 넘기는 클로저는 기본 격리를 물려받아 메인 전용이 되고,
  다른 스레드에서 불리면 앱이 멈춘다(`_dispatch_assert_queue_fail`). 색 토큰 `Odo.dynamic`·`WidgetColor.dynamic` 이 그렇다
- 확인 창·알림의 `isPresented` 는 `Binding(presenting: $상태)`(`Shared/UI/PresentingBinding`) — `.constant(x != nil)` 은 창 밖을 눌러 닫혀도 상태가 남아 다음 창이 안 뜬다
- 서버 enum(정비 종류·단위·언어)은 모델에 **문자열로** 두고 화면에서 enum 으로 바꾼다(모르는 값은 그대로 보임)
- 서버 주소는 `APIConfig` — Debug 는 `http://localhost:8080`(`OdoLog-Info.plist` 의 `NSAllowsLocalNetworking`), 환경변수 `ODOLOG_API_BASE_URL` 로 바꾼다(실제 폰은 맥의 IP). Release 는 `https://odolog.dev`(운영). **진짜 기록이 있는 서버**라 시험은 Debug 로만 한다.
  웹 화면 주소 `APIConfig.webURL` 은 Release 면 같은 값(화면과 API 가 같은 호스트), Debug 는 `http://localhost:5173`(`ODOLOG_WEB_BASE_URL`).
  **약관·개인정보처리방침은 앱에 본문을 두지 않고 웹 `/terms`·`/privacy` 를 연다**(`Shared/UI/LegalLinks` — 내 정보 맨 아래·가입 화면). 본문이 두 벌이면 한쪽만 고친다
- 세션 만료 401 은 `APIClient.onUnauthorized` → `AuthStore` 가 로그인 화면으로(웹 `client.ts` 와 같은 제외 목록). 화면을 떠나 취소된 요청은 `APIError.cancelled` 라 오류로 안 보인다
- **손대지 않은 칸은 저장값을 그대로 보낸다**(규칙 17) — 폼마다 처음 문자열을 들고 있다가 같으면 km·금액 원값
- 주행거리 급증(3배 이상이면서 1만km 이상)은 저장 전에 묻는다 — `OdometerCheck`(웹 `odometer.ts` 의 사본)와 `.odometerJumpConfirm`. 주행거리 갱신·정비·주유·빠른 정비 넷이 쓴다
- **사전 점검**: 명령줄 빌드(`xcodebuild`)는 새 문구를 `Localizable.xcstrings` 에 넣지 않는다. 문구를 더하면 사전에 네 언어를 직접 넣고, 한글 리터럴이 전부 키로 있는지 대조한다(키는 `\(…)` 가 `%@`, 정수는 `%lld`)
- **가져오기는 파일의 `vehicles` 를 원래 바이트로 잘라 보낸다**(`JSONSlice`). `JSONSerialization` 으로 다시 쓰면 40.1 이 40.100000000000001 이 되어 400
- **카카오·구글 로그인**(`Features/Auth/SocialProvider`(곳마다 다른 문구)·`SocialAPI`·`SocialViews`): SDK 없이 시스템 로그인 창(`WebLoginWindow`). 창이 떠 있는 동안 버튼을 끄지 않는다 — 취소를 앱에 알려 주지 않는 일이 있어, 다시 누르면 앞의 창을 정리하고 새로 연다. 답은 창이 닫히는 중에 먼저 오므로 다 닫힌 뒤에 돌려준다 — 바로 시트를 띄우면 iOS 가 거절한다. 서버의 상태 응답에 `app: true` 가 있을 때만 버튼을 보인다 — 옛 서버면 창이 웹 화면에 갇힌다.
  `passwordSet` 이 false 면 비밀번호를 묻는 화면(이메일 변경·탈퇴) 자리에 `SetPasswordView`. **이 버튼이 있으면 앱 스토어 심사에 Sign in with Apple 같은 로그인이 하나 더 필요하다**(`docs/APPSTORE.md`)
- 메일 링크: `odolog://signup/complete?token=`·`odolog://reset-password?token=`·`odolog://email-change/confirm?token=`·`odolog://vehicle-invitations/accept?token=`(공유 수락 시트)·`odolog://vehicles/{id}` 를 받는다. `?new=fuel`·`maintenance`·`services`(시작하기의 빠른 정비) 를 붙이면 그 차의 새 기록 폼까지 연다(다른 폼이 열려 있으면 열지 않음).
  **앱 아이콘 빠른 동작**(`App/QuickActions`)이 이 링크를 쓴다 — 홈 요약의 차량으로 위젯과 같은 때에 다시 만들고(한 대면 주유·정비, 여러 대면 차마다 주유, 넷까지), 로그아웃하면 지운다. 웹 https 링크도 같은 경로로 받게 돼 있어 Universal Links 만 붙이면 된다
- **화면 문구는 `OdoLog/Localizable.xcstrings`**(원문 한국어 + en·ja·zh-Hans). 언어는 웹과 같은 순서 — 계정 언어 > 로그인 전에 고른 언어(`odolog-language`) > 기기 언어.
  `AppLocalization` 이 `Bundle.main` 의 조회를 그 언어로 돌린다. **`String(localized:)` 는 그 조회를 안 거치므로 반드시 `bundle: .app`** 을 넘긴다(빠지면 그 문구만 한국어로 남는다).
  새 문구는 네 언어(`ko` 포함 — 없으면 기기 언어로 샌다)를 같이 채운다. 숫자·날짜·통화 표기도 계정 언어를 따른다.
  **두 문장 이상인 문구는 문장 사이를 `\n` 으로**, 한국어·영어는 문장의 마지막 공백을 `\u{00A0}` 로 적는다(줄 끝에 한 단어만 남지 않게). 키와 네 언어 값이 같이 바뀐다 —
  그리는 자리에서 바꿀 수는 없다(SwiftUI `Text` 는 `Bundle.main` 조회를 거치지 않고 `locale` 로 찾는다)
- **위젯(`OdoLogWidget/` 확장 타깃)은 서버에 묻지 않는다.** 앱이 홈 요약의 다가오는 정비와 일정을(지남 → 곧 → 나머지로 섞어) 계정 언어·단위의 문구로 만들어 App Group(`group.app.odolog.ios`)에 쓰고(`WidgetSync`),
  위젯은 그리기만 한다 — 로그인 경로를 하나로 두려고. 두 타깃이 같이 쓰는 파일은 `WidgetShared/`. 날이 지나면 낡는 값("3일 남음")은 싣지 않는다.
  날짜로 정한 정비는 그날 0시를 함께 실어 위젯 타임라인이 스스로 `지남` 으로 바꾼다(서버와 같은 판정). `곧` 은 기준이 서버에만 있어 앱이 다시 써야 바뀐다
  위젯 색(`WidgetColor`)은 `Tokens.swift` 의 사본이라 토큰을 바꾸면 같이 고친다
- 아이콘은 `ios/Tools/AppIcon.swift` 가 웹 `favicon.svg` 와 같은 좌표로 그린다 — favicon 을 바꾸면 이것도 같이 고쳐 `swift ios/Tools/AppIcon.swift ios/OdoLog/Assets.xcassets/AppIcon.appiconset` 로 다시 만든다.
  웹 홈 화면 아이콘(`frontend/public/icons/`)도 이 PNG 에서 나온다 — `sips -s format png -z 512 512 AppIcon.png --out frontend/public/icons/icon-512.png`(192·180 도 같은 식)
  실행 화면 바탕(`LaunchBackground`)은 `Tokens.swift` 의 `background` 와 같은 값
- **단축어·Siri·제어 센터**(`WidgetShared/RecordIntents`): `NewRecordIntent`(종류 + 차)는 `OpenURLIntent` 로 빠른 동작과 같은 링크(`odolog://vehicles/{id}?new=`)를 연다 — 앱 코드를 부르지 않아 위젯 확장(제어 센터 버튼 `RecordControl`)에서도 같은 동작이다.
  고를 차는 서버에 묻지 않고 App Group 의 `Garage`(앱이 홈 요약을 받을 때마다 `QuickActions.update` 가 씀, 로그아웃이면 비움)에서 읽는다. 차를 안 골랐으면 한 대일 때만 그 차, 여러 대면 Siri 가 묻고, 0대면 `odolog://vehicles`(차량 탭).
  Siri 문장은 `OdoLog/AppShortcuts.xcstrings`(`${applicationName}` 이 들어가야 한다). 인텐트 문구(제목·매개변수·종류 이름)는 **앱과 위젯 두 사전 모두**에 있어야 한다 — 실행되는 쪽 사전에서 찾는다.
  `@Parameter` 가 있는 인텐트에는 `nonisolated` 를 붙이지 못한다(저장 속성이 가변)
- **차 그림**(`Features/Vehicles/Car`): 웹과 같은 그림을 Metal 로. 치수·이름 목록·빛 계산은 웹에서 뽑은 `Resources/car.json` 이라 **손으로 고치지 않는다**(`node tools/ios-car.mjs`). `CarMesh`·`BodyTypeGuess` 는 웹 `carMesh.ts`·`bodyType.ts` 의 사본.
  셰이더는 글로 들어 있어 앱이 처음 쓸 때 기기에서 만든다(`CarLibrary`, 메인 밖) — `.metal` 파일로 두면 빌드하는 맥마다 Metal 도구를 따로 받아야 한다. `CarShader.Uniforms` 는 Swift 와 Metal 의 칸 순서가 같아야 한다.
  바뀌거나 도는 동안만 그린다. `CarView.gestureRecognizerShouldBegin` 은 바깥 스크롤의 손짓에도 불리므로 우리 것(`pan`)만 판단한다 — 다 막으면 차 위에서 화면이 스크롤되지 않는다
- **내 차 사진**(`Features/Vehicles/VehiclePicture`): 차량 상세 맨 위. 올리는 길은 영수증 사진과 같다(`PhotoEncoder`). 못 받으면 차 그림
- **영수증 사진**(`Features/Photos`): 기록 수정 폼의 구역(`RecordPhotosSection`)이 고르는 즉시 올리고 지운다(기록 저장과 따로). `PhotosPicker` 로 고르고 `PhotoEncoder` 가 긴 변 2000px JPEG(2MB 이하)로 다시 그린다 — HEIC 도 여기서 JPEG 가 된다.
  등록 폼에서는 안내만(붙일 기록 id 가 아직 없다). 목록 행의 카메라 표시는 차량의 사진 목록 한 번으로 센다(`PhotosAPI.counts`)
- **오프라인 저장**(`Features/Outbox`): 연결 없이 적은 **새** 주유·정비·지출만 기기의 줄(`outbox.json`)에 두고 연결되면 적은 순서대로 보낸다. 고치기·지우기·빠른 정비는 넣지 않는다.
  답을 못 받은 저장(`.network`)도 넣는다 — 첫 시도의 번호를 그대로 써서 서버에 닿았어도 한 건이다. 연결은 있는데 답만 끊기면 신호가 없으므로 5초·20초·60초 뒤에 다시 보낸다.
  `확인 필요`(`.uncertain`)는 번호가 없던 때의 옛 기록에만 남아 있다. 기록은 계정 이메일을 달고 있어 다른 계정으로는 안 보내고, 세션이 끊겨도 남는다(탈퇴만 지움). 적을 때 통화와 지금 통화가 다르면 금액 있는 기록은 안 보낸다.
  연결 없이 켜면 마지막 계정(`OfflineCache`)으로 들어가고(`AuthStore.provisional`) 연결되면 `/me` 로 확인한다. 차량 상세는 마지막 차량 값으로 새 기록 버튼만. 이 캐시는 로그아웃·세션 끊김에 지운다
- **정비 예정일 알림은 로컬 알림**(`ServiceReminders`). 다음 정비 날짜(주행거리 기준은 서버의 예상 날짜가 있을 때만 — 문구에 "예상")와 일정 마감일을 일주일 전·당일 오전 9시(사용자 시간대)에 예약.
  다시 예약은 로그인·설정 변경·앱 열기·백그라운드 진입, 조회가 하나라도 실패하면 이전 예약 유지. 로그아웃은 `AuthStore.endLocally` 가 지운다. 켜기는 기기 설정(`odolog-service-reminders`)
- 테마(시스템·라이트·다크)는 기기에 `odolog-theme` 로 저장(계정 설정 아님 — 웹도 브라우저에 둔다). 내 정보 "화면" 구역·로그인 화면의 해·달 버튼
- 화면 확인(Debug 만): `SIMCTL_CHILD_ODOLOG_DEBUG_EMAIL`·`_PASSWORD` 로 자동 로그인, `SIMCTL_CHILD_ODOLOG_DEBUG_SCREEN` 에 `home`·`vehicles`·`profile`·차량 공개 id 로 첫 화면
  (`widget` 이면 탭 대신 위젯 세 크기 미리보기 — 홈을 한 번 연 뒤라야 저장된 내용이 있다),
  `SIMCTL_CHILD_ODOLOG_DEBUG_SCROLL` 에 `center`·`bottom`·`0.3` 같은 비율로 긴 화면의 그 높이부터,
  `SIMCTL_CHILD_ODOLOG_DEBUG_URL` 에 링크를 주면 빠른 동작과 같은 길로 연다(`simctl openurl` 은 확인 창이 떠서)
- CSRF: 쿠키 저장소의 `XSRF-TOKEN` 을 헤더로. 토큰 없는 첫 쓰기는 403 `CSRF_REJECTED` 응답이 쿠키를 주므로 한 번만 재시도
- **앱으로 개발 서버에 붙을 땐 백엔드가 `dev` 프로파일이어야 한다.** 기본 설정은 쿠키가 `Secure` 라 `URLSession` 이 http 요청에
  안 실어 보내고, 모든 쓰기가 403 `CSRF_REJECTED` 다. 웹은 브라우저가 `http://localhost` 를 안전한 곳으로 봐서 같은 설정에서도 돈다
- 화면 문구는 `code` 로 고른다(규칙 16). 서버 enum 값(`language` 등)은 **문자열로 받는다** — 옛 앱이 새 값에 해독 실패하지 않게
- **앱이 나가면 API 는 뒤로 호환되게만 바꾼다** — 옛 버전 앱이 남는다. 칸을 지우거나 이름을 바꾸지 않고 더한다
- **화면 시험**: `./scripts/ios-test.sh`(XCUITest 12개, 약 10분) — 테스트 서버(18080)와 새 계정을 스스로 만들고, 로그인·등록·주유·정비·주기·삭제·언어·지출·일정·카카오·구글·탈퇴를 누른다. 카카오·구글은 대역(`FakeKakaoClient`·`FakeGoogleClient`, `--odolog.fake-kakao=이메일`)이라 그쪽 화면 없이 바로 돌아온다. 앞 시험의 기록을 뒤 시험이 쓰므로 순서대로 전부 돌린다. 화면 문구를 바꾸면 `OdoLogUITests` 도 본다. CI 에서는 빌드만 한다(서버가 필요해서)
- **넓은 화면(펼친 iPhone Duo)**: 배치는 기기·방향·크기 등급이 아니라 **지금 쓸 수 있는 폭**으로 정한다(`Shared/Design/AdaptiveWidth`). 720pt 부터 홈·차량 상세가 두 열(`Screen(usesColumns: true)` + `AdaptiveColumns`), 나머지 화면과 `OdoForm`·`OdoList` 는 640pt 로 제한.
  두 열은 `if` 로 가르지 않고 `AnyLayout` 으로 바꾼다 — 다시 만들면 접고 펼 때 안쪽 상태가 사라진다. 안전 영역은 좌우가 다르다(세로 탭 바가 한쪽에만). `UIScreen.main`·기기 종류·방향으로 배치를 정하지 않는다.
  시험은 `ODOLOG_SIMULATOR="iPhone Duo" ./scripts/ios-test.sh -only-testing:OdoLogUITests/DuoUITests`(iOS 27.1 이상 시뮬레이터). 나머지 화면 시험은 가로 탭 바를 찾으므로 일반 아이폰에서 돌린다
- 스위치는 `OdoToggleStyle`(`OdoForm` 이 줌). `OdoForm` 밖에 `Toggle` 을 두면 직접 준다 — 시스템 것은 다크 모드에서 흰 바탕에 흰 손잡이다
- 폼의 제출 버튼은 `.submitRow()`, 글자 칸은 `NamedTextField`(안내 글자만 두면 채운 뒤 무슨 칸인지 모름), 이름과 숫자가 나란한 행은 `AdaptiveStack`(아주 큰 글자에서 세로)
- 기록의 삭제는 수정 폼 맨 아래 `DeleteSection`. 밀기의 삭제 버튼에는 `.tint(Odo.destructiveFill)` 을 꼭 준다 — 안 주면 앱 tint 를 물려받아 다크 모드에서 흰 버튼에 흰 글자가 된다
- 숫자 칸(`NumberField`)은 누르면 적힌 값을 통째로 고른다. 차를 더하거나 빼는 화면은 `WidgetSync.refresh` 를 불러야 탭 바 위 버튼·위젯·아이콘 메뉴의 차 목록이 바로 바뀐다
- 모으는 정보나 `UserDefaults` 같은 사유 필요 API 가 늘면 `PrivacyInfo.xcprivacy`(앱·위젯)와 `docs/APPSTORE.md` 를 같이 고친다
- 빌드 확인: `xcodebuild -project ios/OdoLog.xcodeproj -scheme OdoLog -destination 'platform=iOS Simulator,name=iPhone 17' build`

### 의존 방향

    백엔드:  account → garage
             {account, garage, summary} → {fuel, maintenance, expense, renewal, vehicle, user},  전부 common 을 쓴다
             photo → {fuel, maintenance, expense, vehicle, user}
             share → vehicle → user
             reminder → {summary, maintenance, renewal, user}   홈 요약의 판정을 그대로 쓴다
             fuel → vehicle → user
             expense → vehicle → user
             renewal → vehicle → user
             maintenance → vehicle → user
    프론트:  app → features → shared
             기능 사이: vehicles → {maintenance, fuel, expenses, renewals, shares, reports, photos}, reports → {summary, maintenance}, {maintenance, fuel, expenses} → photos, account → {auth, maintenance}, summary → {maintenance, expenses, renewals}(종류 타입·일정 문구만)

**이 방향은 테스트가 지킨다** — 백엔드 `DependencyDirectionTest`, 프론트 `src/dependency-direction.test.ts` 가 import 를 훑어
허용 목록 밖이면 실패한다. **새 패키지·기능을 만들면 허용 목록에 먼저 더한다** — 등록 안 된 패키지가 있으면 그 자체로 실패한다.

**`account`·`summary`·`garage` 가 백엔드의 조율 층이다** — 프론트의 `app/` 과 같은 성격으로, 여러 기능을 동시에 알아도 되는 자리다.
회원 탈퇴를 `UserService` 에 넣으면 `user → vehicle` 역방향이 생기고, `common` 에 두면 진짜 순환이 된다(모두가 `common` 을 안다).
하는 일에 따라 주입받는 것이 다르다: **순서를 조율**하는 쪽(탈퇴·차량 삭제)은 각 기능의 **서비스**를 받아 실제 삭제는 그쪽에 맡기고,
**읽어서 합치기**만 하는 쪽(홈 요약·차량 목록·내보내기)은 **리포지토리**를 받는다 — 집계에는 소유권 검사·삭제 순서가 필요 없다.
알려진 예외는 가져오기 하나다(위 "건드리기 전에").

`app` 이 여러 기능을 아는 유일한 프론트 층이라 `Header`(`useAuth`)와 `ProtectedRoute` 가 여기 있다.
반대 방향 의존(`user`가 `vehicle`을 알거나, `shared`가 `features`를 아는 것)이 생기면 설계가 잘못된 신호로 보고 재검토한다.

### 세분화가 멈추는 두 지점

깊이를 더 내려갈 수 없는 자리가 둘 있다. 둘 다 **바깥에서 경로를 이름으로 붙잡고 있기** 때문이다.

- `com/odolog/app/OdoLogApplication.java` — `@SpringBootApplication` 의 컴포넌트 스캔 기점이다.
  `bootstrap/` 으로 내리면 `scanBasePackages` / `@EntityScan` / `@EnableJpaRepositories` 를
  손으로 지정해야 하고, 그 순간 "어디까지 스캔되는가"가 코드에서 안 보이게 된다.
- `frontend/src/main.tsx` — `index.html` 의 `<script type="module" src="/src/main.tsx">` 가
  이 경로를 문자열로 가리킨다. 옮기면 HTML 도 같이 고쳐야 한다.

폴더를 옮기면 package 선언과 import 가 같이 바뀐다 — IDE 의 Move 를 쓴다.

## 진행 상황

코드는 끝났고 브라우저 확인(6-B~6-E·7-H)도 2026-10-10 에 한 바퀴 돌았다. **남은 눈 확인은 iOS 를 손으로 눌러 보는 줄,
실제 폰·메일로만 볼 수 있는 줄, VoiceOver 셋(선택), Windows 글꼴이다**(`docs/QA.md` 6-B).
2026-10-28 전체 점검(모든 파일)에서 찾은 열여섯 건 중 열다섯은 10-28·29 에 고쳤고, 고치지 않은 하나와 감수한 대가는
`docs/QA.md` 백로그의 "2026-10-28 전체 점검에서 남은 것" 에 있다.
2026-10-31 전체 점검(높음 없음, 중간 1·낮음 18묶음)은 1번(중간)~8번을 그날, 9~19번을 11-01 에 모두 고쳤다(`docs/QA.md` 백로그 "2026-10-31 전체 점검").
2026-12-10 전체 점검은 11-02·11-28 점검에서 열려 있던 22건과 E2E 기동 실패(vite 8.4 의 중복 서버 잠금)를 고쳤다(`docs/QA.md` 백로그 "2026-12-10 전체 점검").
폰 넷(C-17·C-19·C-21·D-4)은 2026-10-22 에 휴대폰 흉내로 봤다(iOS Safari 는 못 봄). 맥 브라우저로 보는 R-1~R-22 는 2026-10-20 에 끝났고, 그때 찾은 6-F 56 은 2026-10-21 에 고쳤다.
H-9 와 6-G 는 2026-10-16 에 끝냈다.
2026-10-17 두 번째 점검에서 찾은 것(그날 고친 것의 회귀 둘 포함)은 `docs/QA.md` 백로그의 "2026-10-17 점검에서 남은 것" 에 있다.
시도 잠금 저장소를 메모리 밖으로 옮기는 일은 서버가 두 대가 될 때 한다. **운영 메일(SMTP) 설정은 필수다** — 없으면 앱이 뜨지 않고 가입도 끝낼 수 없다.
**"이해하기" 단계가 남아 있다**(2026-10-24 에 배포 전으로 정했으나 공개가 먼저 됐다). 사용자가 구성·코드를 아직 이해하지 못한 상태라, 새 기능 없이 `docs/GUIDE.md` 의 지도와
흐름을 따라 기존 코드를 함께 읽는다 — 진행 방식(파일 1~2개, 한 줄씩 설명, 대안 비교)을 이 단계에서 다시 지킨다.
맥의 `odolog` DB(공개 전까지의 운영 DB)는 V1~V17 적용까지 확인을 마쳤다(V1~V4 는 2026-10-10, V5·V6 은 2026-10-17, V7 은 2026-12-13). V8~V12 는 2026-12-16, V13~V16 은 12-19 에 적용됐다(12-22 에 `flyway_schema_history` 로 확인, 실패 없음). V17(캐릭터)도 12-22 에 적용됐다.
**2026-12-22 부터 운영은 `https://odolog.dev`(AWS 서버)다.** 맥의 `odolog` 스키마는 옮기던 때의 사본이라 이제 개발용이다. 서버에는 접속하지 않는다 — 명령은 사용자가 친다(`docs/DEPLOY.md`). 푸시해도 사이트는 그대로고, 사용자가 `./scripts/deploy.sh` 를 돌려야 바뀐다(Claude 는 돌리지 않는다. `--check` 도 서버에 접속하므로 같다).
검색 노출(SEO)은 1단계(제목·`noindex`·사이트맵·공유 그림)를 2026-12-22 에 올렸고, 미리 그린 HTML·언어별 주소·404 는 12-24 에 만들었다(남은 것은 `docs/QA.md` 백로그).
완료한 작업과 그 근거는 `HISTORY.md` 에 있다. 새 작업을 마치면 `HISTORY.md` 맨 위에 항목을 더하고,
`docs/QA.md` 의 체크리스트에서 그 줄을 지운다. 화면에 무언가를 더하면 6-B 에 확인 줄을 같이 넣는다.

**6-B(1회차 한 바퀴)를 끝내기 전에는 새 점검·보강 라운드를 열지 않는다** (2026-10-05. 6-B 는 2026-10-10 에 끝났다).
10-01 부터 10-04 까지 점검이 연달아 이어지는 동안 화면은 한 번도 사람 눈으로 보지 못했고, 점검마다 고친 것이 다음 점검의 대상이 됐다.
새로 찾은 보안·동시성 문제는 그 자리에서 고치지 않고 `docs/QA.md` 의 **백로그**에 적는다.
막는 수준(데이터 손실·권한 우회)이면 사용자에게 먼저 알리고 고칠지 함께 정한다.
