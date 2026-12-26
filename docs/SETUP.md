# 실행과 검사

내 컴퓨터에서 켜고 테스트하는 방법이다. 운영 서버는 [DEPLOY.md](DEPLOY.md), 구조는 [GUIDE.md](GUIDE.md)에 있다.

## 준비물

Java 17+ · Node 26(`frontend/.nvmrc`) · MariaDB 12 · IntelliJ IDEA(백엔드를 여기서 띄운다).

## 1. 스키마와 계정

개발용 `odolog` 와 테스트용 `odolog_test`·`odolog_migration_test` **셋 다** 필요하다. 테스트는 매 실행마다 표를 지우고 다시 만든다.
`odolog_migration_test` 는 마이그레이션 테스트(`FlywayMigrationTest`) 전용이다 — 스키마를 통째로 비우므로 다른 테스트와 나눴다.

```sql
CREATE DATABASE odolog DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'odolog'@'localhost' IDENTIFIED BY '<비밀번호>';
GRANT ALL PRIVILEGES ON odolog.* TO 'odolog'@'localhost';

CREATE DATABASE odolog_test DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'odolog_test'@'localhost' IDENTIFIED BY 'odolog_test';
GRANT ALL PRIVILEGES ON odolog_test.* TO 'odolog_test'@'localhost';

CREATE DATABASE odolog_migration_test DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON odolog_migration_test.* TO 'odolog_test'@'localhost';

FLUSH PRIVILEGES;
```

표는 앱이 뜰 때 **Flyway** 가 `src/main/resources/db/migration` 으로 만든다. Hibernate 는 `ddl-auto: validate` 로
확인만 하고, 엔티티와 스키마가 다르면 기동을 막는다. 권한을 스키마 단위로 좁힌 것은 계정이 새어도 다른 스키마로
번지지 않게 하기 위해서다. `odolog_test` 의 자격증명은 `src/test/resources/application.yml` 에 그대로 있다(매번 비워지는 로컬 전용).

## 2. 백엔드

IntelliJ 에서 `OdoLogApplication` 을 실행한다. 실행 구성의 Environment variables 에 접속 정보를 넣는다.

```
SPRING_PROFILES_ACTIVE=dev
DB_USERNAME=odolog
DB_PASSWORD=<1단계에서 정한 비밀번호>
```

`application.yml` 에는 `${DB_USERNAME:root}` 형태만 있다 — 파일에 적으면 지워도 커밋 히스토리에 남는다.
`dev` 는 SQL 로그·Swagger·재설정·가입 링크 로그를 켜고 쿠키 `secure` 를 끈다(http). 빠뜨리면 Swagger 가 404 다.
`Started OdoLogApplication` 이 찍히면 <http://localhost:8080/swagger-ui.html> 에서 API 를 쏴 볼 수 있다(CSRF 토큰도 알아서 싣는다).

터미널에서 띄워야 한다면 테스트 계정을 쓴다(`odolog` 계정 비밀번호는 IntelliJ 안에만 있다):

```
SPRING_PROFILES_ACTIVE=dev SPRING_DATASOURCE_URL='jdbc:mariadb://localhost:3306/odolog_test' \
SPRING_DATASOURCE_USERNAME=odolog_test SPRING_DATASOURCE_PASSWORD=odolog_test ./gradlew bootRun
```

`SPRING_PROFILES_ACTIVE=dev` 를 빼면 쿠키가 `secure` 로 나가 http 에서는 로그인이 유지되지 않는다.

**`./gradlew test` 를 돌린 뒤라면 먼저 남은 표를 지운다.** 테스트는 끝날 때 기록 표를 지우지만 세션 표 둘은 남긴다.
비어 있지 않은 스키마를 만나면 Flyway 가 V1 을 이미 적용된 것으로 치고(`baseline-on-migrate`) V2 부터 돌아서,
기록 표가 만들어지지 않은 채 Hibernate 검증에서 기동이 멈춘다.

```
/opt/homebrew/opt/mariadb/bin/mariadb --no-defaults -e "USE odolog_test;
  DROP TABLE IF EXISTS SPRING_SESSION_ATTRIBUTES, SPRING_SESSION, flyway_schema_history;"
```

`odolog_test` 는 테스트마다 비워지는 로컬 전용 스키마라 지워도 잃는 것이 없다.

## 3. 프론트엔드

```
cd frontend
npm install
npm run dev     # http://localhost:5173
```

**포트 5173 은 고정이다.** 백엔드 CORS 허용 주소와 짝이라, 5173 이 이미 점유돼 Vite 가 5174 로 옮겨 뜨면
**모든 요청이 CORS 에서 막힌다.**

## 3-1. iOS 앱 (선택)

`ios/OdoLog.xcodeproj` 를 Xcode 로 열고 시뮬레이터에서 실행한다. Debug 빌드는 `http://localhost:8080` 에 붙는다
(시뮬레이터의 localhost 는 이 맥 — 백엔드를 **`dev` 프로파일로** 먼저 띄운다. 기본 설정의 `Secure` 쿠키는 앱이 http 로 못 보내 로그인이 403 이다). 실제 폰은 `ODOLOG_API_BASE_URL` 에 맥의 주소를 넣어 붙인다. Release 빌드는 `https://odolog.dev` 를 쓴다.

## 3-2. 한 번에 켜기

```
./scripts/run-local.sh          # 서버(8080)와 화면(5173)을 함께. 끄기는 Ctrl+C
./scripts/run-local.sh --fresh  # 기록을 비우고
```

테스트용 `odolog_test` 를 쓰므로 비밀번호가 필요 없고, 테스트를 돌리면 비워진다. IntelliJ 로 8080 을 이미 켜 두었으면 화면만 켠다.

## 4. 검사

```
./gradlew test                  # 백엔드 1101개
cd frontend && npm run test     # 프론트 932개 (vitest)
cd frontend && npm run e2e      # 실제 브라우저 43개 (Playwright). 처음엔 npx playwright install chromium
cd frontend && npm run lint     # oxlint
./scripts/ios-test.sh           # iOS 앱을 시뮬레이터에서 눌러 봄 12개 (약 10분). 접고 펴는 시험 하나는 iPhone Duo 에서만
cd frontend && npm run build    # tsc -b + vite build (화면은 라우트 단위로 나눠 받는다)
```

`main` 푸시와 PR 마다 GitHub Actions 가 백엔드·프론트·E2E 를 돌린다(`.github/workflows/ci.yml`). `ios/` 가 바뀌면 iOS 빌드도(`ios.yml`, macOS 실행기).
**CI 도 H2 가 아니라 MariaDB 컨테이너를 띄운다** — 다른 DB 로 검증하면 "테스트는 통과하는데 운영만 안 바뀌는" 상황이 생긴다.

`npm run e2e` 는 백엔드(`./gradlew bootTestRun`, 테스트 설정, 18080)와 화면(Vite, 5174)을 **따로 띄운다.**
평소 서버(8080·5173)는 개발 DB 를 쓰므로 재사용하지 않는다. 콘솔 오류가 하나라도 나면 실패한다.

## 메일 — 가입 링크·비밀번호 재설정·주소 변경·공유 초대·알림

```
MAIL_USERNAME=<보내는 주소>
MAIL_PASSWORD=<앱 비밀번호>      # Gmail 이면 2단계 인증 후 발급
MAIL_FROM=<보내는 주소>          # 로그인 이름이 주소가 아닌 서비스(SES·Postmark 등)만. 없으면 MAIL_USERNAME
MAIL_HOST=<SMTP 서버>            # 없으면 smtp.gmail.com
MAIL_DAILY_LIMIT=400             # 최근 24시간에 보낼 수. 발송 서비스의 한도보다 작게
```

**운영에는 필수다** — 가입은 메일 링크를 눌러야 끝나므로, 메일 설정이 없으면 아무도 가입할 수 없다.
주 1회 정비 알림도 `MAIL_USERNAME` 이 있어야 돈다 — 없으면 예약 작업이 아예 뜨지 않는다(`odolog.reminder.enabled=false` 로도 끈다).
개발(`dev`)에서는 안 넣어도 앱이 뜬다. 발송만 실패하고 로그에 `ERROR` 로 남는다 — 실패를 올려보내면 가입된 주소에서만 500 이 나서
가입 여부를 알려 주게 된다. 로컬에서는 보내지 못한 링크가 `WARN [개발용] 보내지 못한 재설정 링크: …`·`보내지 못한 가입 링크 (주소): …`·`보내지 못한 주소 변경 링크 (새 주소): …` 로 찍혀
메일 없이도 흐름을 끝까지 볼 수 있다(`dev` 프로파일에서만). E2E 는 그 줄을 `build/e2e-backend.log` 에서 읽어 가입·주소 변경을 마친다. SMTP 연결·읽기·쓰기에는 5초 제한이 있다.

## 프로파일 — dev · 기본 · prod

설정은 세 겹이다. **기본 `application.yml` 이 운영에 안전한 값**이라, 프로파일을 빠뜨려도 개발 설정으로 뜨지 않는다.

| 기본(프로파일 없음)·운영에서 꺼진 것 | 이유 | 켜는 곳 |
|---|---|---|
| Swagger 문서 | 인증이 없고 GET 이라 CSRF 대상도 아니어서 관문이 하나도 없다 | `dev` |
| SQL·bind 로깅 | 이메일·닉네임·BCrypt 해시까지 평문으로 찍힌다 | `dev` |
| 재설정·가입 링크 로그 | 토큰이 로그에 남으면 로그를 보는 사람이 남의 비밀번호를 바꾸거나 남의 주소로 가입한다 | `dev` |
| (반대로 켜진 것) 쿠키 `secure` | 세션 쿠키와 CSRF 쿠키가 같은 스위치를 읽는다 | `dev` 가 끈다(http) |

`SPRING_PROFILES_ACTIVE=prod` 는 그 위에 쿠키 `secure` 를 환경변수와 무관하게 켜고,
`DB_USERNAME`·`DB_PASSWORD`·`MAIL_USERNAME`·`MAIL_PASSWORD`·`APP_BASE_URL`·`CORS_ALLOWED_ORIGINS` 의 기본값을 없앤다 — 빠뜨리거나 비우면 조용히 뜨지 않고 기동이 실패한다(`ProdSettingsCheck`).
`APP_BASE_URL` 은 `https://` 로 시작하고 `/` 로 끝나지 않아야 한다. 앱은 127.0.0.1 에서만 받는다.

주석으로 "배포할 때 끄세요"라고 적는 것과의 차이는 — 주석은 사람이 기억해야 하고, 프로파일은 환경변수가 대신 기억한다.

## 2026-10-03 이전에 만든 DB 를 가져온다면

Flyway 는 기존 DB 를 V1(`db/migration/V1__baseline.sql`)로 **간주**하고 V2 부터 돈다. 그 전에 `ddl-auto: update` 가 만들던 시절의
DB 는 V1 과 다를 수 있고, 다르면 Hibernate 검증이 기동을 막는다. 새로 만드는 DB 는 할 일이 없다.
옛 DB 는 해당하는 것만, **앱을 띄우기 전에** 실행한다(`ddl-auto` 가 지우지도 바꾸지도 않던 것들이다).

```
# 번호판 유니크를 전역 → 소유자별로 (2026-09-07) — 옛 전역 유니크가 남아 있으면 더 엄격한 쪽이 이겨
# 다른 계정끼리도 같은 번호판을 못 쓴다. 검증도 Flyway 도 잡지 못한다
/opt/homebrew/opt/mariadb/bin/mariadb --no-defaults \
  -e "USE odolog; ALTER TABLE vehicles DROP INDEX uk_vehicles_plate_number;"

# 정비 종류 5 → 15개 (2026-09-16) — 네이티브 enum 컬럼을 varchar 로. 값은 보존된다
/opt/homebrew/opt/mariadb/bin/mariadb --no-defaults \
  -e "USE odolog; ALTER TABLE maintenance_records MODIFY COLUMN type VARCHAR(30) NOT NULL;"

# 주유량·금액 선택 입력 (2026-09-23)
/opt/homebrew/opt/mariadb/bin/mariadb --no-defaults -e "USE odolog; \
  ALTER TABLE fuel_records MODIFY COLUMN liters DECIMAL(6,2) NULL; \
  ALTER TABLE fuel_records MODIFY COLUMN total_cost INT NULL;"

# 공개 id (2026-09-26) — 기존 행을 채운 뒤 NOT NULL·유니크. 순서가 중요하다
/opt/homebrew/opt/mariadb/bin/mariadb --no-defaults -e "USE odolog;
  ALTER TABLE vehicles ADD COLUMN public_id VARCHAR(12) NULL;
  UPDATE vehicles SET public_id = LEFT(REPLACE(REPLACE(REPLACE(
    TO_BASE64(RANDOM_BYTES(24)), '+', ''), '/', ''), '=', ''), 12);
  ALTER TABLE vehicles MODIFY public_id VARCHAR(12) NOT NULL;
  ALTER TABLE vehicles ADD CONSTRAINT uk_vehicles_public_id UNIQUE (public_id);
  ALTER TABLE maintenance_records ADD COLUMN public_id VARCHAR(12) NULL;
  UPDATE maintenance_records SET public_id = LEFT(REPLACE(REPLACE(REPLACE(
    TO_BASE64(RANDOM_BYTES(24)), '+', ''), '/', ''), '=', ''), 12);
  ALTER TABLE maintenance_records MODIFY public_id VARCHAR(12) NOT NULL;
  ALTER TABLE maintenance_records ADD CONSTRAINT uk_maintenance_records_public_id UNIQUE (public_id);
  ALTER TABLE fuel_records ADD COLUMN public_id VARCHAR(12) NULL;
  UPDATE fuel_records SET public_id = LEFT(REPLACE(REPLACE(REPLACE(
    TO_BASE64(RANDOM_BYTES(24)), '+', ''), '/', ''), '=', ''), 12);
  ALTER TABLE fuel_records MODIFY public_id VARCHAR(12) NOT NULL;
  ALTER TABLE fuel_records ADD CONSTRAINT uk_fuel_records_public_id UNIQUE (public_id);"

# 영어권 대응 (2026-09-29) — 더 이상 받지 않는 전화번호 컬럼
/opt/homebrew/opt/mariadb/bin/mariadb --no-defaults -e "USE odolog; ALTER TABLE users DROP COLUMN phone;"

# 정비 비용·주행거리 선택 입력 (2026-09-30)
/opt/homebrew/opt/mariadb/bin/mariadb --no-defaults -e "USE odolog; ALTER TABLE maintenance_records MODIFY COLUMN cost INT NULL, MODIFY COLUMN service_odometer INT NULL;"
```

`RANDOM_BYTES` 는 암호학적 난수라 앱의 `SecureRandom` 과 같은 성질이다. 그 사이 `ddl-auto` 가 알아서 붙이던 컬럼
(09-29 의 사용자 설정 넷과 기록의 `currency` — 기존 행은 `KO`·`Asia/Seoul`·`KRW`·`KM_PER_L` 로 채운다 —, 10-03 의 `vehicles.version` 등)이
빠져 있다면 `V1__baseline.sql` 과 `SHOW CREATE TABLE` 을 견줘 맞춘다. 맞지 않으면 검증이 기동을 막으므로 조용히 틀어지지는 않는다.
