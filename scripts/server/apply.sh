# 서버에서 도는 부분. deploy.sh 가 ssh 로 넘겨 줌(서버에 두지 않음)
#   인자: 백엔드(0/1) 화면(0/1) 보안헤더(0/1) 새 DB 변경(0/1)
# 백엔드 → 보안 헤더 → 화면 순. 새 화면이 옛 서버를 부르지 않게
set -uo pipefail

BACKEND=$1 WEB=$2 HEADERS=$3 MIGRATION=$4

APP=/opt/odolog
WWW=/var/www/odolog
SNIPPET=/etc/nginx/snippets/odolog-headers.conf
STAGE="$HOME/odolog-deploy"
SITE=https://odolog.dev
# 도메인으로 부르되 이 서버로. 밖의 DNS·방화벽과 무관하게 nginx 까지 봄
LOCAL="--resolve odolog.dev:443:127.0.0.1"

fail() { echo "   ✗ $1"; exit 1; }

# 로그인 안 한 요청의 답은 401 JSON. DB 의 세션 표까지 닿아야 나옴
api_ok() {
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:8080/api/users/me)
  [ "$code" = 401 ]
}

wait_api() {
  for _ in $(seq 1 45); do
    api_ok && return 0
    sleep 2
  done
  return 1
}

# 실행 중인 jar 를 덮어쓰면 앱이 죽을 수 있어 옆에 만들고 이름을 바꿈
swap_jar() {
  sudo cp "$1" "$APP/odolog.jar.new" \
    && sudo chown --reference="$APP/odolog.jar" "$APP/odolog.jar.new" \
    && sudo chmod --reference="$APP/odolog.jar" "$APP/odolog.jar.new" \
    && sudo mv "$APP/odolog.jar.new" "$APP/odolog.jar" \
    && sudo systemctl restart odolog
}

# 출력이 없으면 통과. 첫 화면이 부르는 파일이 전부 오는지, 보안 헤더가 인라인 스크립트를 허용하는지
web_problem() {
  local head page asset code hash
  # shellcheck disable=SC2086
  page=$(curl -s $LOCAL --max-time 5 "$SITE/") || { echo "첫 화면이 열리지 않음"; return; }
  [ "$page" = "$(cat "$WWW/index.html")" ] || { echo "첫 화면이 올린 파일과 다름"; return; }
  for asset in $(printf '%s' "$page" | grep -oE '/assets/[A-Za-z0-9._-]+\.(js|css)' | sort -u) /sw.js /robots.txt /sitemap.xml; do
    # shellcheck disable=SC2086
    code=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' $LOCAL --max-time 5 "$SITE$asset")
    case "$code" in
      "200 text/html"*) echo "$asset 자리에 첫 화면이 나옴(파일 없음)"; return ;;
      200*) ;;
      *) echo "$asset → $code"; return ;;
    esac
  done
  # shellcheck disable=SC2086
  head=$(curl -s -o /dev/null -D - $LOCAL --max-time 5 "$SITE/")
  hash=$(python3 -c '
import base64, hashlib, re, sys
for body in re.findall(r"<script>([\s\S]*?)</script>", open(sys.argv[1], encoding="utf-8").read()):
    print(base64.b64encode(hashlib.sha256(body.encode()).digest()).decode())' "$WWW/index.html")
  for h in $hash; do
    printf '%s' "$head" | grep -qF "sha256-$h" || { echo "보안 헤더가 첫 화면의 스크립트를 막음(CSP 해시 다름)"; return; }
  done
}

# 함수로 감싸 끝까지 읽은 뒤 실행. 안의 명령이 ssh 로 들어오는 이 글을 먹지 않게
main() {
api_ok || echo "   ! 올리기 전부터 앱이 응답하지 않습니다"

if [ "$BACKEND" = 1 ]; then
  echo "   DB 백업 중..."
  sudo "$APP/backup.sh" || fail "백업이 실패해 아무것도 바꾸지 않았습니다"
  BACKUP=$(sudo sh -c 'ls -t /var/backups/odolog/odolog-*.sql.gz | head -1')
  sudo gzip -t "$BACKUP" || fail "백업 파일이 깨져 아무것도 바꾸지 않았습니다: $BACKUP"
  echo "   백업: $BACKUP"

  sudo cp -p "$APP/odolog.jar" "$APP/odolog.jar.prev" || fail "지금 버전을 보관하지 못해 멈췄습니다"
  echo "   새 버전으로 바꾸고 다시 켜는 중 (최대 90초)..."
  if swap_jar "$STAGE/odolog.jar" && wait_api; then
    echo "   앱 정상"
  elif [ "$MIGRATION" = 1 ]; then
    # DB 가 이미 새 모양일 수 있어 jar 만 되돌리면 기록이 어긋남
    echo "   ✗ 새 버전이 켜지지 않았습니다. DB 구조가 바뀌는 버전이라 저절로 되돌리지 않았습니다."
    echo "     직전 백업: $BACKUP"
    echo "     직전 버전: $APP/odolog.jar.prev"
    sudo journalctl -u odolog -n 30 --no-pager
    exit 1
  else
    echo "   ✗ 새 버전이 켜지지 않아 이전 버전으로 되돌립니다"
    sudo journalctl -u odolog -n 30 --no-pager
    if swap_jar "$APP/odolog.jar.prev" && wait_api; then
      echo "   되돌림 완료. 사이트는 이전 버전으로 정상입니다"
    else
      echo "   !! 되돌린 뒤에도 응답이 없습니다. sudo journalctl -u odolog -n 40 --no-pager"
    fi
    exit 1
  fi
fi

if [ "$WEB" = 1 ] || [ "$HEADERS" = 1 ]; then
  sudo rm -rf "$APP/web.prev" && sudo cp -a "$WWW" "$APP/web.prev" \
    && sudo cp -p "$SNIPPET" "$APP/odolog-headers.conf.prev" || fail "지금 화면을 보관하지 못해 멈췄습니다"

  restore_web() {
    echo "   ✗ $1 — 화면을 이전 것으로 되돌립니다"
    sudo cp -a "$APP/web.prev/." "$WWW/"
    sudo cp -p "$APP/odolog-headers.conf.prev" "$SNIPPET"
    sudo nginx -t -q && sudo systemctl reload nginx
    sleep 1
    local problem
    problem=$(web_problem)
    [ -z "$problem" ] && echo "   되돌림 완료. 사이트는 이전 화면으로 정상입니다" || echo "   !! 되돌린 뒤에도 문제: $problem"
    exit 1
  }

  if [ "$HEADERS" = 1 ]; then
    sudo cp "$STAGE/odolog-headers.conf" "$SNIPPET" || restore_web "보안 헤더를 바꾸지 못함"
    sudo nginx -t -q || restore_web "nginx 설정 오류"
    sudo systemctl reload nginx || restore_web "nginx 를 다시 읽지 못함"
  fi
  if [ "$WEB" = 1 ]; then
    # 부르는 파일을 먼저, 화면(HTML)을 나중에. 그 사이에 온 손님이 없는 파일을 부르지 않게
    # 옛 assets 는 남김. 열어 둔 탭이 아직 부름
    sudo tar --no-same-owner --exclude='./*.html' --exclude=./sw.js -xzf "$STAGE/web.tar.gz" -C "$WWW" \
      && sudo tar --no-same-owner -xzf "$STAGE/web.tar.gz" -C "$WWW" --wildcards './*.html' ./sw.js \
      || restore_web "화면 파일을 풀지 못함"
  fi

  sleep 1
  PROBLEM=$(web_problem)
  [ -z "$PROBLEM" ] || restore_web "$PROBLEM"
  echo "   화면 정상"
fi
}

main </dev/null
