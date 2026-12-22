# 오도로그 프론트엔드

Vite + React + TypeScript. 백엔드(Spring Boot)는 저장소 루트의 `src/`에 있다.

## 실행

```
npm install
npm run dev     # http://localhost:5173
```

**백엔드가 http://localhost:8080 에 떠 있어야 한다.** 세션 쿠키 인증이라
백엔드 CORS 허용 주소(`application.yml` 의 `odolog.cors.allowed-origins`, 기본 `http://localhost:5173`)와 이 개발 서버 포트가 일치해야 한다.
포트 5173 이 이미 쓰이고 있으면 Vite 가 5174 로 옮겨 뜨는데, **그러면 모든 요청이 막힌다** —
먼저 쓰고 있는 것을 끄고 5173 으로 띄워야 한다.

## 스크립트

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` | 타입 검사(`tsc -b`) 후 프로덕션 빌드 |
| `npm run test` | 단위·화면 테스트 (vitest) |
| `npm run e2e` | 실제 브라우저 E2E (Playwright). 처음엔 `npx playwright install chromium`. 테스트용 백엔드(18080)와 화면(5174)을 직접 띄운다 |
| `npm run lint` | oxlint |
| `npm run preview` | 빌드 결과 미리보기. `/api` 를 8080 으로 넘겨주므로 백엔드가 떠 있어야 한다 |
| `node tools/og-image.mjs` | 공유 미리보기 그림(`public/og.png`) 다시 만들기. 맥에서만 같은 그림이 나온다 |

운영용 빌드는 `VITE_API_BASE_URL= npm run build` 로 만든다(화면과 API 가 같은 주소). 올리는 순서는 `docs/DEPLOY.md`.

프로젝트 전체 구조와 설계 결정은 저장소 루트의 `README.md`·`CLAUDE.md`, 디자인 시스템은 `docs/DESIGN.md` 참고.
