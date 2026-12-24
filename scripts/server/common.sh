# deploy.sh · pull-backups.sh 가 함께 쓰는 것. 직접 실행하지 않음
# 서버 주소는 저장소에 적지 않음. Tailscale 이 알려 주고, 다르면 deploy.env 나 환경변수로

# shellcheck source=/dev/null
[ -f deploy.env ] && . ./deploy.env

say() { printf '\n\033[1m▶ %s\033[0m\n' "$1"; }
warn() { printf '   \033[33m! %s\033[0m\n' "$1"; }
die() { printf '\n\033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }

SSH_KEY="${ODOLOG_SSH_KEY:-$HOME/.ssh/odolog.pem}"
# ServerAlive: 붙은 뒤 끊기면 1분 안에 포기. 저절로 도는 백업이 멈춘 채 남아 다음 날 것까지 막지 않게
SSH_OPTS="-i $SSH_KEY -o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=4"

find_server() {
  SERVER="${ODOLOG_SERVER:-}"
  if [ -z "$SERVER" ]; then
    local ip
    ip=$(tailscale ip -4 odolog 2>/dev/null | head -1) || true
    [ -n "$ip" ] || die "서버 주소를 찾지 못했습니다. 맥의 Tailscale 이 켜져 있는지 보세요."
    SERVER="ubuntu@$ip"
  fi
  [ -f "$SSH_KEY" ] || die "접속 열쇠가 없습니다: $SSH_KEY"
}

# shellcheck disable=SC2086
remote() { ssh $SSH_OPTS "$SERVER" "$@"; }
