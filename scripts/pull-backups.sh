#!/usr/bin/env bash
#
# 서버의 DB 백업을 맥에 한 벌 더. 맥에서 실행
#
#   ./scripts/pull-backups.sh
#
# 서버의 백업은 같은 디스크에만 쌓여 서버가 없어지면 함께 사라짐
#   받는 곳: ~/odolog-backups (ODOLOG_BACKUP_DIR 로 바꿈)
#   보관: 14일. 개인정보처리방침에 백업은 약 2주라고 적어 서버와 같게
#
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/server/common.sh

LOCAL_DIR="${ODOLOG_BACKUP_DIR:-$HOME/odolog-backups}"
KEEP_DAYS=14

say "백업 받기"
find_server
mkdir -p "$LOCAL_DIR"
chmod 700 "$LOCAL_DIR"

# 서버의 폴더는 root 만 읽음. 쓰는 중인 .part 는 뺌
rsync -a --ignore-existing --rsync-path='sudo rsync' -e "ssh $SSH_OPTS" \
  --include='odolog-*.sql.gz' --exclude='*' "$SERVER:/var/backups/odolog/" "$LOCAL_DIR/" \
  || die "백업을 받지 못했습니다. Tailscale 이 켜져 있는지 보세요."

# 받다 끊긴 파일은 지움. 다음에 다시 받음
for f in "$LOCAL_DIR"/odolog-*.sql.gz; do
  [ -e "$f" ] || die "서버에 백업이 하나도 없습니다. 자동 백업이 도는지 확인하세요."
  gzip -t "$f" 2>/dev/null || { warn "깨진 파일을 지웠습니다: $(basename "$f")"; rm -f "$f"; }
done
chmod 600 "$LOCAL_DIR"/odolog-*.sql.gz

LATEST=$(ls -1t "$LOCAL_DIR"/odolog-*.sql.gz | head -1)
if [ -n "$(find "$LATEST" -mtime +1)" ]; then
  # 새 백업이 끊긴 때에 옛것까지 지우면 남는 것이 없음
  warn "최근 이틀 안의 백업이 없습니다. 서버의 자동 백업을 확인하세요. 옛 백업은 지우지 않았습니다"
else
  find "$LOCAL_DIR" -name 'odolog-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
fi

COUNT=$(ls -1 "$LOCAL_DIR"/odolog-*.sql.gz | wc -l | tr -d ' ')
printf '\n\033[32m✓ %s 에 %s개 (최신: %s)\033[0m\n\n' "$LOCAL_DIR" "$COUNT" "$(basename "$LATEST")"
