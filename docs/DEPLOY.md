# 오도로그 운영 문서 (배포)

`https://odolog.dev` 가 어떻게 떠 있고, 무엇을 어떻게 다루는지. 2026-12-22 에 처음 올렸다.
비밀번호·열쇠 파일·서버 관리용 주소는 여기에 적지 않는다.

## 지금 상태

- 웹 공개, 누구나 가입 가능. iOS 앱의 배포용 빌드도 이 서버를 쓴다(앱 스토어에는 아직 없음, `docs/APPSTORE.md`)
- 서버: AWS Lightsail 서울, Ubuntu 24.04, 2GB + 스왑 2GB. 월 12달러쯤, 후불
- 도메인: Cloudflare 에서 산 `odolog.dev`. DNS 는 A 레코드 하나(프록시 끔, 회색 구름)와 Google Search Console 확인용 TXT 하나. **TXT 는 지우지 않는다** — 지우면 소유 확인이 풀린다.
  메일용으로 CNAME 셋(`…_domainkey`)·`bounce` 의 MX 와 TXT·`_dmarc` TXT 가 더 있다(Amazon SES 서울, 2026-12-24). 지우면 메일이 스팸으로 가거나 막힌다
- 소프트웨어: nginx, Java 17, MariaDB 12.3, certbot, Tailscale

    손님 ──https──▶ nginx(80·443) ──┬─ 화면 파일  /var/www/odolog
                                    └─ /api/  ──▶ 앱(127.0.0.1:8080) ──▶ MariaDB(127.0.0.1:3306)
    나   ──Tailscale──▶ SSH(22)

- 인터넷에 열린 문은 80·443 뿐이다. SSH 는 Tailscale 로만, 앱과 DB 는 서버 안에서만 받는다
- 구름을 주황색으로 바꾸지 않는다. nginx 가 보는 손님 주소가 Cloudflare 것이 되어 로그인 시도 제한이 사람을 가르지 못한다

## 서버 안의 자리

| 자리 | 무엇 |
|---|---|
| `/opt/odolog/odolog.jar` | 앱 |
| `/var/www/odolog` | 화면 파일(`frontend/dist`) |
| `/etc/odolog/odolog.env` | 비밀값과 주소(권한 600). 모양은 `deploy/odolog.env.example` |
| `/etc/systemd/system/odolog.service` | 앱을 켜고 재부팅 뒤에도 살리는 설정 |
| `/etc/nginx/sites-available/odolog` | `deploy/nginx/odolog.conf` |
| `/etc/nginx/snippets/odolog-headers.conf` | 보안 헤더 |
| `/etc/letsencrypt/live/odolog.dev/` | 인증서. 2027-03-22 까지이고 그 전에 certbot 이 갱신 |
| `/var/backups/odolog/` | DB 백업, 14일 치 |
| `/var/log/nginx/odolog.access.log` | 접속 기록, 14일 치 |

## 서버에 들어가기 (맥 창)

맥의 Tailscale 을 켜고 친다. 주소는 Tailscale 앱에서 `odolog` 를 누르면 나온다.

    ssh -i ~/.ssh/odolog.pem ubuntu@<odolog 의 Tailscale 주소>

못 들어가면 Lightsail → `odolog` → Networking 에서 `SSH 22` 를 잠깐 열고, 고친 뒤 다시 지운다.

## 자주 쓰는 명령 (서버 창)

    systemctl is-active odolog nginx mariadb           # 켜져 있나
    sudo systemctl restart odolog                      # 앱 다시 켜기
    sudo journalctl -u odolog -n 40 --no-pager         # 앱 로그
    sudo nginx -t && sudo systemctl reload nginx       # nginx 설정 확인 후 적용
    sudo ls -lh /var/backups/odolog                    # 백업 목록

## 서버 재시작

접속할 때 `System restart required` 가 보이면 보안 업데이트가 재시작을 기다리는 것이다. 2026-12-26 에 이 순서로 했고 저절로 다 켜졌다.

    systemctl is-enabled odolog nginx mariadb tailscaled cron   # 다섯 줄 모두 enabled 여야 함. tailscaled 가 안 켜지면 못 들어감
    sudo /opt/odolog/backup.sh
    sudo reboot

다시 들어가 `systemctl is-active …`, `systemctl --failed`, `curl -s https://odolog.dev/api/health` 를 본다. 켜진 직후의 502 는 앱이 아직 켜지는 중이다(1분쯤).
`do-release-upgrade`(우분투 버전 올리기)는 하지 않는다.

## 새 버전 올리기

맥 창에서 한 줄. Tailscale 이 켜져 있어야 한다.

    cd ~/Desktop/Studio/Project/odolog
    ./scripts/deploy.sh

| 옵션 | 하는 일 |
|---|---|
| (없음) | 테스트 → 빌드 → 서버와 견줘 **바뀐 것만** 올림 → 확인. 올리기 전에 한 번 묻는다 |
| `--check` | 무엇이 바뀌었는지만 본다. 아무것도 올리지 않는다 |
| `-y` | 묻지 않는다. DB 구조가 바뀌는 버전이면 그래도 묻는다 |
| `--skip-tests` | 테스트를 건너뛴다(급할 때만) |

푸시해도 사이트는 그대로다. 이 스크립트를 돌려야 바뀐다. 커밋하지 않은 파일도 올라가므로 있으면 알려 준다.

| 바뀐 것 | 올릴 때 | 확인에 실패하면 |
|---|---|---|
| 화면·보안 헤더 | 끊김 없음 | 이전 화면으로 되돌린다 |
| 백엔드 | DB 를 백업하고 다시 켠다. 몇십 초 끊김 | 이전 jar 로 되돌린다 |
| 새 DB 변경(`V…sql`) | `db` 를 적어야 진행한다 | **되돌리지 않고 멈춘다.** DB 가 이미 새 모양일 수 있어서. 백업과 이전 jar 의 자리를 알려 준다 |
| `deploy/nginx/odolog.conf` | 올리지 않고 다르다고만 알린다. 손으로 바꾸고 `sudo nginx -t && sudo systemctl reload nginx` | — |

#### 사이트 설정 바꾸기

`./scripts/deploy.sh` 가 "odolog.conf 가 서버와 다릅니다" 라고 할 때. **화면을 먼저 올린 뒤에** 한다(새 설정은 `app.html` 을 찾는다).

맥 창:

    cd ~/Desktop/Studio/Project/odolog
    scp -i ~/.ssh/odolog.pem deploy/nginx/odolog.conf ubuntu@<Tailscale 주소>:~/odolog-deploy/

서버 창(문법이 틀리면 저절로 이전 설정으로 되돌린다):

    ls -l /var/www/odolog/app.html
    sudo cp /etc/nginx/sites-available/odolog /opt/odolog/odolog.conf.prev
    sudo cp ~/odolog-deploy/odolog.conf /etc/nginx/sites-available/odolog
    sudo nginx -t && sudo systemctl reload nginx && echo 적용됨 || { sudo cp /opt/odolog/odolog.conf.prev /etc/nginx/sites-available/odolog; echo 되돌림; }

이전 것은 서버의 `/opt/odolog/` 에 한 벌 남는다(`odolog.jar.prev`·`web.prev`·`odolog-headers.conf.prev`).
2026-12-22 에 맥의 가짜 서버로 성공·실패를 모두 돌려 봤다. 진짜 서버에서는 2026-12-24 에 성공하는 쪽을 확인했다(되돌림은 아직).

### 스크립트 없이 손으로

스크립트가 안 될 때만. 올리기 전에 테스트(`./gradlew test`, `npm run test`)가 모두 통과했는지 본다.

#### 화면만

    cd ~/Desktop/Studio/Project/odolog
    (cd frontend && VITE_API_BASE_URL= npm run build)
    COPYFILE_DISABLE=1 tar --no-xattrs -czf ~/odolog-deploy/web.tar.gz -C frontend/dist .
    ls -lh ~/odolog-deploy/web.tar.gz
    scp -i ~/.ssh/odolog.pem ~/odolog-deploy/web.tar.gz ubuntu@<Tailscale 주소>:~/odolog-deploy/
    ssh -i ~/.ssh/odolog.pem ubuntu@<Tailscale 주소> 'sudo tar xzf ~/odolog-deploy/web.tar.gz -C /var/www/odolog --no-same-owner && echo 적용됨'

`frontend/index.html` 의 인라인 스크립트를 고쳤으면 보안 헤더 파일(`deploy/nginx/odolog-headers.conf`)도 같이 올린다. 안 올리면 그 스크립트가 막혀 다크 모드에서 화면이 밝게 번쩍인다.

    scp -i ~/.ssh/odolog.pem deploy/nginx/odolog-headers.conf ubuntu@<Tailscale 주소>:~/odolog-deploy/
    ssh -i ~/.ssh/odolog.pem ubuntu@<Tailscale 주소> 'sudo cp ~/odolog-deploy/odolog-headers.conf /etc/nginx/snippets/ && sudo nginx -t && sudo systemctl reload nginx'

`ls` 의 크기가 `0B` 면 보내지 않는다(400K 안팎이 맞다). `적용됨` 이 나오면 끝이고 재시작은 필요 없다.

#### 백엔드까지

**1. 맥 창** — 만들고 보내기

    cd ~/Desktop/Studio/Project/odolog
    ./gradlew bootJar
    (cd frontend && VITE_API_BASE_URL= npm run build)
    cp build/libs/odolog-0.0.1-SNAPSHOT.jar ~/odolog-deploy/odolog.jar
    COPYFILE_DISABLE=1 tar --no-xattrs -czf ~/odolog-deploy/web.tar.gz -C frontend/dist .
    scp -i ~/.ssh/odolog.pem ~/odolog-deploy/odolog.jar ~/odolog-deploy/web.tar.gz ubuntu@<Tailscale 주소>:~/odolog-deploy/

`VITE_API_BASE_URL=` 을 비워야 화면이 같은 주소의 `/api` 를 부른다.

**2. 서버 창** — 백업하고 바꾸기

    sudo /opt/odolog/backup.sh
    sudo cp /opt/odolog/odolog.jar /opt/odolog/odolog.jar.prev
    sudo cp ~/odolog-deploy/odolog.jar /opt/odolog/odolog.jar
    sudo tar xzf ~/odolog-deploy/web.tar.gz -C /var/www/odolog --no-same-owner
    sudo systemctl restart odolog

켜지는 동안 몇십 초는 "서버가 잠시 응답하지 않습니다" 가 뜬다. 문제가 있으면 `odolog.jar.prev` 를 되돌려 다시 켠다.
**DB 구조가 바뀐 버전(새 `V…sql`)은 jar 만 되돌려서는 안 된다** — 올리기 직전 백업이 필요하다.
올린 뒤에는 로그인해서 차량 하나를 열어 본다.
화면만 올리는 것은 2026-12-22 에 해 봤고, jar 교체는 아직 이 순서로 해 보지 않았다.

## 백업

- 매일 한국 시간 03:30(서버 시계는 UTC 라 cron 에는 18:30). `deploy/backup.sh`
- 2026-12-22 에 손으로 한 번 돌려 다른 스키마에 되살려 봤다. 저절로 도는 것은 12-23·24 의 03:30 파일로 확인
- 서버가 통째로 없어질 때를 위해 맥에도 받는다. `./scripts/auto-backup.sh` 를 한 번 돌려 두면 맥이 매일 오전 9시와 로그인할 때 저절로 받는다(Tailscale 이 켜져 있어야 함).
  못 받았거나 서버에 이틀째 새 백업이 없으면 맥 화면에 창이 뜬다. 확인은 `./scripts/auto-backup.sh status`, 끄기는 `off`.
  스크립트를 `~/Library/Application Support/odolog-backup` 에 복사해 두고 거기서 돌므로, `scripts/` 의 백업 스크립트를 고치면 `./scripts/auto-backup.sh` 를 다시 돌린다.
  당장 받으려면 `./scripts/pull-backups.sh`.
  `~/odolog-backups` 에 쌓이고, 방침에 백업은 약 2주라고 적어 14일이 지난 것은 저절로 지운다

## 멈추면 알림 받기

밖의 감시 서비스가 `https://odolog.dev/api/health` 를 몇 분마다 부른다. 200 이 아니면(앱이 꺼짐 502, DB 끊김 503, 서버가 없어짐) 메일이 온다.
서버 안에서 감시하면 서버가 통째로 멈췄을 때 알릴 수 없어서 밖에 둔다. 앱을 다시 켜는 배포 때도 몇십 초 멈추므로 메일이 올 수 있다.

## 카카오 로그인

`/etc/odolog/odolog.env` 의 `KAKAO_CLIENT_ID`·`KAKAO_CLIENT_SECRET` 으로 켠다. 문제가 생기면 두 줄을 지우고 `sudo systemctl restart odolog` — 카카오만 꺼지고 이메일 로그인은 그대로다.
카카오 콘솔의 리다이렉트 URI 는 `https://odolog.dev/api/auth/kakao/callback`. 켜졌는지는 `curl -s https://odolog.dev/api/auth/kakao` 가 `{"enabled":true,"app":true}` 인지로 본다(`app` 은 iOS 앱의 카카오 버튼이 보는 값).

## 구글 로그인

`/etc/odolog/odolog.env` 의 `GOOGLE_CLIENT_ID`·`GOOGLE_CLIENT_SECRET` 으로 켠다. 비우면 구글만 꺼진다. 구글 클라우드 콘솔의 승인된 리디렉션 URI 는 `https://odolog.dev/api/auth/google/callback`.
켜졌는지는 `curl -s https://odolog.dev/api/auth/google` 가 `{"enabled":true,"app":true}`. nginx 의 화면 주소 목록에 `/signup/google` 이 있어야 처음 온 사람이 닉네임 화면을 본다(없으면 404).
콘솔의 앱 게시 상태가 `테스트` 면 등록한 사람만 들어온다. `프로덕션` 이어야 누구나 된다.

## 메일 발송 (Amazon SES 서울)

`/etc/odolog/odolog.env` 의 `MAIL_HOST=email-smtp.ap-northeast-2.amazonaws.com`·`MAIL_PORT=587`·`MAIL_USERNAME`·`MAIL_PASSWORD`·`MAIL_FROM=no-reply@odolog.dev`.
사용자 이름과 비밀번호는 SES 콘솔의 `SMTP 설정` 에서 만든 것이고, 비밀번호는 만들 때 한 번만 보인다. 잃으면 새로 만들어 바꾸고 옛것은 IAM 에서 지운다.
SES 의 한도는 하루 5만 통이지만 앱이 먼저 멈춘다(아래). 반송이 5%, 스팸 신고가 0.1% 를 넘으면 AWS 가 발송을 막을 수 있다 — SES 콘솔의 `평판 지표` 에서 본다.
안 나가면 `sudo journalctl -u odolog --since '10 min ago' --no-pager | grep -E '메일 발송 실패|Caused by'`. `535` 는 사용자 이름·비밀번호, `554` 는 보내는 주소가 확인 안 된 것이다.

## 메일 한도

최근 24시간에 400통까지 보내고 멈춘다(누가 가입 요청을 쏟아부어도 평판과 요금이 상하지 않게). 닿으면 로그에 `메일 …통을 보내 … 멈춥니다` 가 남는다. 지금 몇 통인지(서버 창):

    sudo mariadb odolog -e "SELECT COALESCE(SUM(sent),0) AS sent_24h FROM mail_send_counts WHERE hour_start > NOW() + INTERVAL 9 HOUR - INTERVAL 25 HOUR"

표의 시각은 한국 시간이고 서버 시계는 UTC 라 9시간을 더한다. 발송 서비스를 바꾸면 `/etc/odolog/odolog.env` 에 `MAIL_DAILY_LIMIT` 을 적는다.

## 비용과 계정

- 예전 AWS 계정이 있어 무료 크레딧을 받지 못했다. 처음부터 유료
- 서버는 **정지해도 요금이 나간다.** 그만두려면 백업을 받고 삭제하며, 고정 IP 도 같이 지운다(서버 없이 남기면 요금)
- AWS 는 MFA 를 켰다. Cloudflare 는 이메일 인증

## 처음 올릴 때 걸렸던 것

- Ubuntu 24.04 의 nginx 는 1.24 라 `http2 on` 을 모른다 → `listen 443 ssl http2`
- 우분투 기본 MariaDB 는 필요한 11.8 보다 낮다 → MariaDB 공식 저장소에서 12.3
- `tailscale serve` 가 443 을 쓰므로 nginx 를 공개하기 전에 `sudo tailscale serve reset`
- 가입을 막아 둔 채 공개했더니 화면에는 "실패" 로만 보였다. 고장이 아니라 설정이었다
- 화면을 올렸는데 그대로였다 → 맥의 `web.tar.gz` 가 0바이트였다. 프로젝트 폴더로 옮기지 않고 명령을 친 것으로 보인다. 크기를 보고 보낸다
- 맥 명령을 서버 창에 친 적이 있다. 줄 앞이 `ubuntu@` 면 서버 창이다

나만 쓰는 비공개로 되돌리려면 `deploy/nginx/odolog-private.conf` 를 쓴다.
남은 일은 `docs/QA.md` 의 "배포 체크리스트".
