#!/usr/bin/env bash
# OdoLog DB 백업 — 매일 cron 으로. 영수증 사진도 DB 안에 있어 이 덤프 하나가 전부
# 한국 시간 03:30. 서버 시계가 UTC 라 18:30 으로 적음
#   /etc/cron.d/odolog-backup:  30 18 * * * root /opt/odolog/backup.sh
# 접속 정보는 /etc/odolog/backup.cnf(권한 600)
#   [client]
#   user=odolog_backup
#   password=...
# 백업 전용 계정은 읽기만: GRANT SELECT, LOCK TABLES, SHOW VIEW, TRIGGER ON odolog.* TO 'odolog_backup'@'localhost';
set -euo pipefail

BACKUP_DIR=/var/backups/odolog
KEEP_DAYS=14

umask 077
mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/odolog-$(date +%F-%H%M).sql.gz"

# --single-transaction: 잠그지 않고 한 시점의 스냅숏(InnoDB)
mariadb-dump --defaults-extra-file=/etc/odolog/backup.cnf \
    --single-transaction --routines --triggers --hex-blob odolog | gzip > "$file.part"
mv "$file.part" "$file"

find "$BACKUP_DIR" -name 'odolog-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
