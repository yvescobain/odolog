#!/usr/bin/env bash
#
# 서버의 DB 백업을 맥이 매일 저절로 받아 오게. 맥에서 실행
#
#   ./scripts/auto-backup.sh          켜기(다시 하면 새 스크립트로 바꿈)
#   ./scripts/auto-backup.sh status   마지막 결과 보기
#   ./scripts/auto-backup.sh off      끄기. 받아 둔 백업은 그대로
#
# 매일 오전 9시와 로그인할 때 pull-backups.sh 를 돌림. 잠자던 맥은 깨어날 때
# 못 받았거나 새 백업이 이틀째 없으면 창을 띄움. 하루에 한 번만
#
set -euo pipefail

LABEL="${ODOLOG_AGENT_LABEL:-dev.odolog.backup}"
# 데스크탑의 저장소에서 바로 돌리지 않음. 예약 실행은 macOS 가 데스크탑 읽기를 막음
HOME_DIR="$HOME/Library/Application Support/odolog-backup"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/$LABEL.log"
RESULT="$HOME_DIR/result"
NOTIFIED="$HOME_DIR/notified"
HELLO="$HOME_DIR/hello"
FILES="scripts/auto-backup.sh scripts/pull-backups.sh scripts/server/common.sh"
TRIES=3
RETRY_WAIT="${ODOLOG_RETRY_WAIT:-60}"

# 알림 센터가 아니라 창. 알림은 앱별 권한·집중 모드에 막히면 오류도 없이 사라짐
# 닫을 때까지 기다리고, 안 보면 한 시간 뒤 스스로 닫힘(다음 실행을 막지 않게)
tell() {
  osascript -e 'on run argv' \
    -e 'display alert "오도로그 백업" message (item 1 of argv) buttons {"확인"} default button 1 giving up after 3600' \
    -e 'end run' "$1" >/dev/null 2>&1 || true
}

# launchd 가 부르는 쪽. 복사해 둔 폴더에서 돎
run() {
  cd "$HOME_DIR"
  local out reason='' i
  out=$(mktemp)
  # 함수가 끝난 뒤에도 지울 수 있게 값을 지금 넣음
  # shellcheck disable=SC2064
  trap "rm -f '$out'" EXIT

  for i in $(seq 1 "$TRIES"); do
    if bash scripts/pull-backups.sh >"$out" 2>&1; then
      reason=''
      # 받기는 됐는데 서버가 새로 만들지 않는 경우. pull-backups.sh 는 경고만 하고 성공으로 끝남
      grep -q '최근 이틀 안의 백업이 없습니다' "$out" && reason='서버에 새 백업이 없습니다. 서버의 자동 백업을 확인하세요.'
      break
    fi
    reason=$(sed $'s/\033\\[[0-9;]*m//g' "$out" | grep '✗' | tail -1 | sed 's/^✗ //') || true
    [ -n "$reason" ] || reason='백업을 받지 못했습니다.'
    # 로그인 직후에는 Tailscale 이 아직 안 붙어 있음
    [ "$i" = "$TRIES" ] || sleep "$RETRY_WAIT"
  done

  { echo "── $(date '+%F %T')"; sed $'s/\033\\[[0-9;]*m//g' "$out"; } >>"$LOG"
  tail -n 500 "$LOG" >"$LOG.tmp" && mv "$LOG.tmp" "$LOG"

  if [ -z "$reason" ]; then
    echo "$(date '+%F %T') 성공" >"$RESULT"
    rm -f "$NOTIFIED"
    # 켠 직후 한 번. 진짜 실패 때와 같은 길로 창이 뜨는지 보여 줌
    if [ -f "$HELLO" ]; then
      rm -f "$HELLO"
      tell '자동 백업을 켰습니다. 백업에 문제가 생기면 이런 창으로 알려 드립니다.'
    fi
    return 0
  fi
  echo "$(date '+%F %T') 실패: $reason" >"$RESULT"
  if [ "$(cat "$NOTIFIED" 2>/dev/null)" != "$(date +%F)" ]; then
    date +%F >"$NOTIFIED"
    tell "$reason"
  fi
  return 1
}

stop_agent() { launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true; }

install() {
  cd "$(dirname "$0")/.."
  stop_agent
  mkdir -p "$HOME_DIR/scripts/server" "$(dirname "$PLIST")" "$(dirname "$LOG")"
  chmod 700 "$HOME_DIR"
  local file
  for file in $FILES; do cp "$file" "$HOME_DIR/$file"; done
  rm -f "$HOME_DIR/deploy.env" "$RESULT" "$NOTIFIED"
  touch "$HELLO"
  [ ! -f deploy.env ] || cp deploy.env "$HOME_DIR/"

  # 예약 실행의 PATH 는 짧아 tailscale 이 없음
  cat >"$PLIST" <<PLIST_END
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$HOME_DIR/scripts/auto-backup.sh</string><string>run</string></array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>${ODOLOG_AGENT_PATH:-/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin}</string>
    <key>HOME</key><string>$HOME</string>
    <key>LANG</key><string>ko_KR.UTF-8</string>
    <key>ODOLOG_AGENT_LABEL</key><string>$LABEL</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>0</integer></dict>
</dict>
</plist>
PLIST_END
  plutil -lint -s "$PLIST"
  launchctl bootstrap "gui/$(id -u)" "$PLIST"

  echo "켰습니다. 매일 오전 9시와 로그인할 때 받습니다."
  printf '첫 백업을 받는 중'
  for _ in $(seq 1 30); do
    [ ! -f "$RESULT" ] || break
    printf '.'
    sleep 1
  done
  echo
  if [ -f "$RESULT" ]; then
    status
    ! grep -q 성공 "$RESULT" || echo "화면에 확인 창이 떴으면 끝입니다."
  else
    echo "아직 끝나지 않았습니다. Tailscale 이 켜져 있는지 보고, 몇 분 뒤 ./scripts/auto-backup.sh status"
  fi
}

status() {
  if ! launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
    echo "꺼져 있습니다. 켜기: ./scripts/auto-backup.sh"
    return 1
  fi
  echo "마지막 실행: $(cat "$RESULT" 2>/dev/null || echo '아직 없음')"
  local dir latest
  # 받는 곳은 설정(deploy.env)으로 바뀔 수 있음
  dir=$(cd "$HOME_DIR" && . scripts/server/common.sh >/dev/null 2>&1; echo "${ODOLOG_BACKUP_DIR:-$HOME/odolog-backups}")
  latest=$(ls -1t "$dir"/odolog-*.sql.gz 2>/dev/null | head -1) || true
  echo "가장 최근 백업: ${latest:-없음}"
  echo "기록: $LOG"
}

case "${1:-on}" in
  on)     install ;;
  run)    run ;;
  status) status ;;
  off)
    stop_agent
    rm -f "$PLIST"
    rm -rf "$HOME_DIR"
    echo "껐습니다. 받아 둔 백업은 그대로입니다."
    ;;
  *) echo "알 수 없는 옵션: $1"; sed -n '3,8p' "$0"; exit 2 ;;
esac
