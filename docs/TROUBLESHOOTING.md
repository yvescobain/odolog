# 트러블슈팅

개발하며 실제로 겪은 문제만 적는다. 증상 → 원인 → 해결 순서다.

## 타입 스케일 토큰을 쓰자 버튼 글자가 작아졌다

랜딩의 `시작하기` 버튼 글자가 작아져 눈에 잘 안 들어왔다.

**원인**: `text-[0.9375rem]` 같은 임의 값을 `text-body` 토큰으로 일괄 교체하면서
`shared/ui/base/button.tsx` 까지 바꿨는데, 이 파일은 `cva` 로 클래스를 조립한다.

```
base  : "… text-[0.875rem] font-medium …"     ← 14px
size  : { lg: "h-13 px-8 text-body" }         ← 15px
```

`cva` 는 클래스를 **이어 붙이기만** 하고 충돌을 해결하지 않는다. 둘 다 최종 `class` 에 남고, 승자는
CSS 에 쓰인 순서가 정한다. Tailwind 는 **토큰 유틸리티를 임의 값보다 먼저** 배치한다.

```css
/* 교체 전 — 15px 이 뒤에 있어 이긴다 */
.text-\[0\.875rem\]  { font-size: .875rem  }
.text-\[0\.9375rem\] { font-size: .9375rem }

/* 교체 후 — 토큰이 앞으로 가서 14px 이 이긴다 */
.text-body            { font-size: .9375rem }
.text-\[0\.875rem\]  { font-size: .875rem  }
```

**해결**: 당시에는 `button.tsx` 의 size variant 만 임의 값으로 되돌렸다. 되돌린 뒤 빌드 CSS 의 규칙 순서가 교체 전과 같은지 확인했다.
`tsc`·`oxlint`·`vite build` 는 전부 통과했고, 빌드 CSS 를 선언 단위로 비교해도 "사라진 선언 없음"이었다 —
**순서가 바뀐 것은 그 비교로 잡히지 않는다.** (2026-10-05 부터는 `cva` 결과를 아래 항목의 프로젝트 `cn` 에 다시 넣어
size 의 토큰이 base 의 14px 을 대체한다.)

## 카드 제목이 굵지 않고, 라벨 크기가 없었다

위 문제를 쫓다 더 큰 것이 나왔다. **기본 `cn`(tailwind-merge 계열)은 커스텀 테마 이름을 크기로 인식하지 못하고
색 유틸리티로 추정한다.** 그래서 한 문자열에 크기 토큰과 색이 같이 있으면 크기가 지워진다.

```js
cn('text-caption', 'text-strong')      // → 'text-strong'    크기가 사라진다
cn('text-[0.8125rem]', 'text-strong')  // → 둘 다 남는다      임의 값은 크기로 인식
cn('text-sm', 'text-strong')           // → 둘 다 남는다      기본 스케일도 인식
```

`CardTitle` 은 `cn("font-heading text-section text-strong", …)` 이었다. `text-section` 이 DOM 에 닿지 못해,
카드 제목 열 곳이 17px·굵기 600·자간 -0.022em 을 전부 잃고 16px·굵기 400 으로 렌더되고 있었다(2026-09-11 부터).

**해결**: 처음에는 `cn()` 을 거치는 네 파일(`card`·`label`·`button`·`state`)에서 크기를 임의 값으로 풀어 적었다.
**2026-10-05 에 뿌리를 고쳤다** — `shared/ui/cn.ts` 가 `createCn` 에 타입 스케일 토큰을 `font-size` 그룹으로 등록해,
`cn('text-caption', 'text-strong')` 이 둘 다 남는다. 지금은 모든 파일이 토큰을 쓰고, `cn.test.ts` 가 토큰마다 확인한다.

**검증**: 클래스 이름을 바꾸는 작업에서는 빌드 CSS 비교만으로는 부족하고, **병합 함수의 출력을 직접 봐야 한다.**

## 주유 기록을 수정하면 연비 카드가 두 개로 보인다

차량 상세에서 주유 기록을 수정하고 저장하면 `연비` 카드가 화면에 둘 나타났다. 새로고침하면 하나로 돌아왔다.
콘솔에는 이 경고가 떠 있었다.

```
Warning: Encountered two children with the same key, `0`.
Keys should be unique so that components maintain their identity across updates.
```

**원인**: 당시에는 "다시 계산시켜야 하는 카드"를 `key` 를 바꿔 재생성하는 방식으로 갱신했는데, 오른쪽 열의 형제 셋이
**같은 `key` 를 갖고 있었다.**

```tsx
<NextServiceCard  key={maintenanceVersion} />   // 0
<FuelSummaryCard  key={fuelVersion} />          // 0  ← 충돌
<FuelSection      key={fuelListVersion} />      // 0  ← 충돌
```

React 는 같은 부모 안에서 key 로 자식을 짝짓는다. 버전 값이 전부 `0` 에서 시작해 짝이 밀리면서 카드가 둘로 남았다.

**해결**: key 에 접두사를 붙여 형제 사이에서 유일하게 만들었다(`` key={`fuel-summary-${fuelVersion}`} ``).
**`key` 를 재생성 장치로 쓸 때는 값이 아니라 "형제 사이에서 유일한 문자열"이어야 한다.** 타입 검사·린트·빌드는 이걸 잡지 못한다.
(2026-10-05 에 차량 상세가 TanStack Query 로 옮기면서 재생성용 key 자체가 없어졌다.)

## `@EnableJpaAuditing` 을 어디에 두느냐로 테스트가 두 번 깨졌다

**1차 — `OdoLogApplication` 에 붙였더니 `@WebMvcTest` 22개가 전부 실패했다.**

```
UserControllerTest > 회원가입 성공 시 201과 사용자 정보를 반환한다 FAILED
    java.lang.IllegalArgumentException: JPA metamodel must not be empty
```

**원인**: `@WebMvcTest` 는 JPA 를 로드하지 않는데, `@EnableJpaAuditing` 이 등록하는 리스너는 엔티티 메타모델을 요구한다.
메인 클래스의 애노테이션은 `@WebMvcTest` 에도 그대로 적용된다.

**2차 — 별도 `@Configuration` 으로 옮겼더니 이번엔 `@DataJpaTest` 가 깨졌다.**

```
UserRepositoryTest > 사용자를 저장하면 id와 createdAt이 채워진다 FAILED
```

**원인**: `@DataJpaTest` 는 JPA 와 무관한 `@Configuration` 을 걸러낸다. Auditing 이 꺼져 `created_at` 이 null 인 채로 INSERT 되어 NOT NULL 위반이 났다.

**해결**: 별도 설정 클래스(`common/config/JpaAuditingConfig`)에 두고, 리포지토리 테스트에만 `@Import` 로 끌어온다.

```java
@DataJpaTest
@Import(JpaAuditingConfig.class)   // 빠뜨리면 created_at 이 null 로 INSERT 된다
class UserRepositoryTest { ... }
```

`@Import` 를 깜빡하면 조용히 넘어가지 않고 NOT NULL 위반으로 바로 터진다 — 이 선택의 안전장치가 그것이다.
`@MappedSuperclass` 는 테이블을 만들지 않고 필드만 자식에 합치므로 컬럼 이름·타입은 그대로였다(실제 DB 로 확인):

```
/opt/homebrew/opt/mariadb/bin/mariadb --no-defaults -e "USE odolog; SHOW COLUMNS FROM users LIKE '%_at';"
```

## `mysql` 명령어로 접속 시 `Access denied`

터미널의 `mysql` 명령어는 사실 MariaDB 클라이언트다. `~/.my.cnf` 에 이전에 쓰던 계정의 비밀번호가 남아 있어
접속 시 자동으로 같이 전송되는데, 이게 현재 DB 계정 정보와 달라서 `--no-defaults` 없이 접속하면 `Access denied` 가 났다.

**원인**: `~/.my.cnf` 에 저장된 자격증명이 실제 DB 계정과 다름.

**해결**: `--no-defaults` 로 기존 설정 파일을 무시하고 접속한다.

```
/opt/homebrew/opt/mariadb/bin/mariadb --no-defaults -e "USE odolog; SHOW TABLES;"
```

`user@localhost` 계정은 비밀번호 해시가 문자 그대로 `'invalid'` 라서 비밀번호로는 접속되지 않고 유닉스 소켓으로만 붙는다.
그래서 TCP 로 접속하는 JDBC 에는 쓸 수 없고 진단 용도로만 쓴다(아래 항목).

## IntelliJ에서 실행 시 `Access denied for user 'root'@'localhost'`

애플리케이션 시작이 실패하고 아래 로그가 남았다.

```
SQL Error: 1698, SQLState: 28000
(conn=300) Access denied for user 'root'@'localhost'
...
Unable to determine Dialect without JDBC metadata
```

**원인**: 두 가지가 겹쳐 있었다.

1. IntelliJ 실행 구성에 환경변수 `DB_USERNAME` / `DB_PASSWORD` 가 없어 `application.yml` 의 기본값 `${DB_USERNAME:root}` 가 쓰였다.
2. 애초에 `odolog` 스키마에 접근할 수 있는 계정이 없었다. 평소 쓰던 `user@localhost` 는 `unix_socket` 인증이라 JDBC 로는 쓸 수 없다.

**해결**: 앱 전용 계정을 만들고 `odolog` 스키마 권한만 준 뒤, IntelliJ 실행 구성의 Environment variables 에 넣었다.

```sql
CREATE USER 'odolog'@'localhost' IDENTIFIED BY '<비밀번호>';
GRANT ALL PRIVILEGES ON odolog.* TO 'odolog'@'localhost';
FLUSH PRIVILEGES;
```

`Unable to determine Dialect without JDBC metadata` 는 별개의 원인이 아니라, 연결에 실패해 Hibernate 가 DB 종류를 알아내지 못해 따라온 2차 에러다.
