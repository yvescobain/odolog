#!/usr/bin/env bash
#
# 오도로그 배포. 맥에서 실행
#
#   ./scripts/deploy.sh               테스트 → 빌드 → 바뀐 것만 올리기 → 확인
#   ./scripts/deploy.sh --check       무엇이 바뀌었는지만 보기(아무것도 올리지 않음)
#   ./scripts/deploy.sh -y            묻지 않고 진행(DB 구조가 바뀌면 그래도 물음)
#   ./scripts/deploy.sh --skip-tests  테스트 건너뜀(급할 때만)
#
# 백엔드·화면·보안 헤더를 서버의 것과 견줘 다른 것만 올림. 확인에 실패하면 이전 것으로 되돌림
# 새 DB 변경(V…sql)이 있으면 되돌리지 않고 멈춤. 자세한 것은 docs/DEPLOY.md
#
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/server/common.sh

ASSUME_YES=0 CHECK_ONLY=0 SKIP_TESTS=0
for arg in "$@"; do
  case "$arg" in
    -y|--yes)     ASSUME_YES=1 ;;
    --check)      CHECK_ONLY=1 ;;
    --skip-tests) SKIP_TESTS=1 ;;
    *) echo "알 수 없는 옵션: $arg"; sed -n '3,10p' "$0"; exit 2 ;;
  esac
done

JAR=build/libs/odolog-0.0.1-SNAPSHOT.jar
DIST=frontend/dist
HEADERS_FILE=deploy/nginx/odolog-headers.conf
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

# ─────────────────────────────────────────────────────────────
say "1/5  서버 연결"
find_server
remote true </dev/null || die "서버에 접속하지 못했습니다. Tailscale 이 켜져 있는지 보세요."
echo "   연결됨"

# ─────────────────────────────────────────────────────────────
if [ "$SKIP_TESTS" = 1 ] || [ "$CHECK_ONLY" = 1 ]; then
  say "2/5  테스트 건너뜀"
else
  say "2/5  테스트 (백엔드가 바뀌었으면 몇 분)"
  # 통과하면 조용히, 실패하면 끝부분을 보임
  ./gradlew test --console=plain >"$STAGE/test.log" 2>&1 \
    || { grep -E 'FAILED|error:' "$STAGE/test.log" | head -20; die "백엔드 테스트가 실패했습니다. 아무것도 올리지 않았습니다.
    자세히: build/reports/tests/test/index.html"; }
  echo "   백엔드 통과"
  (cd frontend && npm run -s lint && npm run -s test) >"$STAGE/test.log" 2>&1 \
    || { tail -40 "$STAGE/test.log"; die "프런트 테스트가 실패했습니다. 아무것도 올리지 않았습니다."; }
  echo "   프런트 통과"
fi

# ─────────────────────────────────────────────────────────────
say "3/5  빌드"
./gradlew -q bootJar || die "백엔드 빌드가 실패했습니다."
# 빈 값이라야 화면이 같은 주소의 /api 를 부름
(cd frontend && VITE_API_BASE_URL='' npm run -s build >"$STAGE/build.log" 2>&1) \
  || { cat "$STAGE/build.log"; die "화면 빌드가 실패했습니다."; }
grep -rqE 'http://localhost:(8080|18080)' "$DIST/assets" && die "화면이 개발 서버 주소를 부르도록 빌드됐습니다."
echo "   앱 $(du -h "$JAR" | cut -f1 | tr -d ' ') · 화면 $(du -sh "$DIST" | cut -f1 | tr -d ' ')"

# ─────────────────────────────────────────────────────────────
say "4/5  서버와 견주기"
BACKEND=0 WEB=0 HEADERS=0 MIGRATION=0

python3 scripts/server/jar-contents.py "$JAR" > "$STAGE/jar.local"
remote 'sudo python3 - /opt/odolog/odolog.jar' < scripts/server/jar-contents.py > "$STAGE/jar.server" \
  || die "서버의 앱 파일을 읽지 못했습니다."
[ "$(head -1 "$STAGE/jar.local")" = "$(head -1 "$STAGE/jar.server")" ] || BACKEND=1
tail -n +2 "$STAGE/jar.local" | sort > "$STAGE/sql.local"
tail -n +2 "$STAGE/jar.server" | sort > "$STAGE/sql.server"
NEW_SQL=$(comm -23 "$STAGE/sql.local" "$STAGE/sql.server")
[ -z "$NEW_SQL" ] || MIGRATION=1
[ -z "$(comm -13 "$STAGE/sql.local" "$STAGE/sql.server")" ] \
  || die "서버의 앱이 이 폴더보다 새 버전입니다(DB 변경 파일이 더 많음). git pull 을 먼저 하세요."

(cd "$DIST" && find . -type f -exec shasum -a 256 {} +) > "$STAGE/web.sums"
[ -s "$STAGE/web.sums" ] || die "화면 빌드 결과가 비어 있습니다."
remote 'cd /var/www/odolog && sha256sum -c --quiet >/dev/null 2>&1' < "$STAGE/web.sums" || WEB=1

remote 'cat /etc/nginx/snippets/odolog-headers.conf' </dev/null > "$STAGE/headers.server" || die "서버의 보안 헤더 파일을 읽지 못했습니다."
cmp -s "$HEADERS_FILE" "$STAGE/headers.server" || HEADERS=1

mark() { [ "$1" = 1 ] && printf '바뀜 → 올림' || printf '같음'; }
echo "   백엔드     $(mark $BACKEND)"
echo "   화면       $(mark $WEB)"
echo "   보안 헤더  $(mark $HEADERS)"
[ "$MIGRATION" = 0 ] || warn "새 DB 변경: $(echo "$NEW_SQL" | tr '\n' ' ')"

# 사이트 설정은 인증서가 걸려 있어 저절로 바꾸지 않음
remote 'cat /etc/nginx/sites-available/odolog' </dev/null 2>/dev/null | cmp -s - deploy/nginx/odolog.conf \
  || warn "deploy/nginx/odolog.conf 가 서버와 다릅니다. 이 스크립트는 바꾸지 않습니다(docs/DEPLOY.md)"

# 커밋 안 한 것도 올라감. 새 파일을 빠뜨린 커밋이 여러 번 있었음
DIRTY=$(git status --short -- src frontend deploy scripts build.gradle)
if [ -n "$DIRTY" ]; then
  warn "커밋하지 않은 파일이 있습니다(?? 는 새 파일). 올리는 데는 문제없지만 GitHub 에는 없습니다"
  echo "$DIRTY" | sed 's/^/       /'
fi

if [ $((BACKEND + WEB + HEADERS)) = 0 ]; then
  printf '\n\033[32m✓ 서버가 이미 최신입니다. 올릴 것이 없습니다.\033[0m\n\n'
  exit 0
fi
[ "$CHECK_ONLY" = 0 ] || { printf '\n확인만 했습니다. 올리려면 ./scripts/deploy.sh\n\n'; exit 0; }

if [ "$MIGRATION" = 1 ]; then
  printf '\nDB 구조가 바뀌는 버전입니다. 실패해도 저절로 되돌리지 않습니다.\n계속하려면 "db" 를 적으세요: '
  read -r reply
  [ "$reply" = db ] || die "취소했습니다. 아무것도 올리지 않았습니다."
elif [ "$ASSUME_YES" = 0 ]; then
  [ "$BACKEND" = 0 ] || printf '\n앱을 다시 켜는 몇십 초 동안 사이트가 멈춥니다.'
  printf '\nhttps://odolog.dev 에 올릴까요? [y/N] '
  read -r reply
  case "$reply" in [yY]*) ;; *) die "취소했습니다. 아무것도 올리지 않았습니다." ;; esac
fi

# ─────────────────────────────────────────────────────────────
say "5/5  올리기"
mkdir "$STAGE/send"
[ "$BACKEND" = 0 ] || cp "$JAR" "$STAGE/send/odolog.jar"
[ "$WEB" = 0 ] || COPYFILE_DISABLE=1 tar --no-xattrs -czf "$STAGE/send/web.tar.gz" -C "$DIST" .
[ "$HEADERS" = 0 ] || cp "$HEADERS_FILE" "$STAGE/send/"
remote 'mkdir -p ~/odolog-deploy' </dev/null
# shellcheck disable=SC2086
scp -q $SSH_OPTS "$STAGE"/send/* "$SERVER:odolog-deploy/" || die "보내지 못했습니다. 사이트는 그대로입니다."
echo "   보냄"

remote "bash -s -- $BACKEND $WEB $HEADERS $MIGRATION" < scripts/server/apply.sh \
  || die "올리지 못했습니다. 위 내용을 확인하세요."

# 밖에서 손님이 보는 것
[ "$(curl -s --max-time 15 https://odolog.dev/ | shasum)" = "$(shasum < "$DIST/index.html")" ] \
  || die "서버 안에서는 정상인데 밖에서 새 화면이 보이지 않습니다. https://odolog.dev 를 열어 보세요."
CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 https://odolog.dev/api/users/me || true)
[ "$CODE" = 401 ] || die "밖에서 API 가 응답하지 않습니다(HTTP ${CODE:-없음})."

printf '\n\033[32m✓ 배포 완료 — https://odolog.dev\033[0m\n   로그인해서 차량 하나를 열어 보세요.\n\n'
