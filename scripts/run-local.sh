#!/usr/bin/env bash
#
# 맥에서 오도로그 켜기. 서버(8080)와 화면(5173)을 함께
#
#   ./scripts/run-local.sh          켜기. 끄려면 Ctrl+C
#   ./scripts/run-local.sh --fresh  기록을 비우고 켜기
#
# 연습용 DB(odolog_test)를 씀. 테스트를 돌리면 비워짐. 진짜 기록으로 보려면 IntelliJ 로 켬
# 8080 이 이미 켜져 있으면(IntelliJ) 그 서버를 쓰고 화면만 켬
#
set -euo pipefail
cd "$(dirname "$0")/.."

FRESH=0
for arg in "$@"; do
  case "$arg" in
    --fresh) FRESH=1 ;;
    *) echo "알 수 없는 옵션: $arg"; exit 2 ;;
  esac
done

say() { printf '\n\033[1m▶ %s\033[0m\n' "$1"; }
die() { printf '\n\033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }
listening() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

# 테스트 설정(src/test/resources/application.yml)에 그대로 있는 연습용 계정
db() {
  "$(brew --prefix)/opt/mariadb/bin/mariadb" --no-defaults -h 127.0.0.1 -uodolog_test -podolog_test -N odolog_test -e "$1"
}

LOG=build/run-local.log
BACK='' FRONT=''
stop() {
  trap - EXIT INT TERM
  [ -z "$FRONT" ] || kill "$FRONT" 2>/dev/null || true
  # gradle 이 띄운 앱까지. 이 스크립트가 켠 것만
  if [ -n "$BACK" ]; then
    lsof -nP -t -iTCP:8080 -sTCP:LISTEN 2>/dev/null | xargs kill 2>/dev/null || true
    kill "$BACK" 2>/dev/null || true
  fi
  printf '\n껐습니다.\n'
  exit "${1:-0}"
}

listening 5173 && die "5173 이 이미 켜져 있습니다. 화면을 켜 둔 다른 창을 먼저 끄세요."

if listening 8080; then
  say "1/2  서버: 이미 켜져 있는 8080 을 씁니다"
  [ "$FRESH" = 0 ] || die "--fresh 는 서버가 꺼져 있을 때만 됩니다."
else
  say "1/2  서버 켜기 (연습용 DB)"
  db 'SELECT 1' >/dev/null 2>&1 || die "연습용 DB 에 접속하지 못했습니다. MariaDB 를 켜세요: brew services start mariadb"

  # 테스트가 남긴 반쪽 표가 있으면 켜지지 않음(Flyway 가 V1 을 건너뜀). 온전할 때만 이어서 씀
  WHOLE=$(db "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='odolog_test' AND table_name IN ('flyway_schema_history','users')")
  if [ "$FRESH" = 1 ] || [ "$WHOLE" != 2 ]; then
    echo "   빈 DB 로 시작합니다"
    TABLES=$(db "SELECT GROUP_CONCAT(CONCAT('\`',table_name,'\`')) FROM information_schema.tables WHERE table_schema='odolog_test'")
    [ "$TABLES" = NULL ] || db "SET FOREIGN_KEY_CHECKS=0; DROP TABLE $TABLES"
  fi

  mkdir -p build
  trap 'stop 1' EXIT
  trap 'stop 0' INT TERM
  SPRING_PROFILES_ACTIVE=dev SPRING_DATASOURCE_URL='jdbc:mariadb://localhost:3306/odolog_test' \
    SPRING_DATASOURCE_USERNAME=odolog_test SPRING_DATASOURCE_PASSWORD=odolog_test \
    ./gradlew -q bootRun >"$LOG" 2>&1 </dev/null &
  BACK=$!
  for _ in $(seq 1 90); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://localhost:8080/api/users/me)" = 401 ] && break
    kill -0 "$BACK" 2>/dev/null || { BACK=''; tail -30 "$LOG"; die "서버가 켜지지 않았습니다. 전체 로그: $LOG"; }
    sleep 1
  done
  [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://localhost:8080/api/users/me)" = 401 ] || die "서버가 응답하지 않습니다. 로그: $LOG"
  echo "   켜짐"
fi

trap 'stop 1' EXIT
trap 'stop 0' INT TERM
say "2/2  화면 켜기"
(cd frontend && exec node_modules/.bin/vite --strictPort) &
FRONT=$!
for _ in $(seq 1 30); do listening 5173 && break; sleep 0.5; done
listening 5173 || die "화면이 켜지지 않았습니다."

printf '\n\033[32m✓ http://localhost:5173\033[0m   끄기: Ctrl+C\n'
[ -z "$BACK" ] || printf '   메일이 없어 가입 링크는 로그에 있습니다:  grep "가입 링크" %s | tail -1\n\n' "$LOG"
wait "$FRONT"
