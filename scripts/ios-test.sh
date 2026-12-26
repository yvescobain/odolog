#!/usr/bin/env bash
#
# iOS 앱의 화면을 자동으로 눌러 보는 시험. 맥에서 실행
#
#   ./scripts/ios-test.sh                    시뮬레이터에서 전부
#   ./scripts/ios-test.sh -only-testing:…    뒤에 붙인 것은 xcodebuild 로 그대로
#
# 테스트용 서버(18080, odolog_test)를 띄우고 새 계정을 만들어 돌린 뒤 끔
# 화면 사진과 결과: build/ios-test.xcresult (더블 클릭하면 Xcode 로 열림)
#
set -euo pipefail
cd "$(dirname "$0")/.."

die() { printf '\n\033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }
DEVICE="${ODOLOG_SIMULATOR:-iPhone 17}"
SERVER=http://localhost:18080
LOG=build/e2e-backend.log
PASSWORD=garage-e2e-2741
EMAIL="ios-$(date +%s)@e2e.test"
WORK=$(mktemp -d)

lsof -nP -iTCP:18080 -sTCP:LISTEN >/dev/null 2>&1 && die "18080 이 이미 켜져 있습니다. 브라우저 테스트가 도는 중이면 끝난 뒤에."

BACK=''
stop() {
  [ -z "$BACK" ] || { lsof -nP -t -iTCP:18080 -sTCP:LISTEN 2>/dev/null | xargs kill 2>/dev/null || true; kill "$BACK" 2>/dev/null || true; }
  rm -rf "$WORK"
}
trap stop EXIT
trap 'exit 130' INT TERM

echo "▶ 서버 켜기"
# 카카오·구글은 대역(FakeKakaoClient·FakeGoogleClient). 늘 이 이메일의 같은 사람
./gradlew -q bootTestRun --args="--odolog.fake-kakao=kakao-$EMAIL --odolog.fake-google=google-$EMAIL" >"$WORK/server.log" 2>&1 </dev/null &
BACK=$!
for _ in $(seq 1 90); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 $SERVER/api/users/me)" = 401 ] && break
  kill -0 "$BACK" 2>/dev/null || { tail -20 "$WORK/server.log"; die "서버가 켜지지 않았습니다."; }
  sleep 1
done

# 쓰기 요청은 쿠키의 토큰을 헤더로도 보내야 함. 첫 요청이 쿠키를 받아 옴
send() {
  local token
  token=$(awk '$6=="XSRF-TOKEN"{print $7}' "$WORK/cookies" 2>/dev/null | tail -1) || true
  curl -s -o /dev/null -w '%{http_code}' -b "$WORK/cookies" -c "$WORK/cookies" -X POST "$SERVER$1" \
    -H 'Content-Type: application/json' -H "X-XSRF-TOKEN: $token" -d "$2"
}
echo "▶ 계정 만들기"
send /api/users/signup-verification '{}' >/dev/null
# 본문은 변수로. 맥의 옛 bash 는 "$( )" 안의 겹친 따옴표를 잘못 읽음
BODY='{"email":"'$EMAIL'","language":"KO"}'
CODE=$(send /api/users/signup-verification "$BODY")
[ "$CODE" = 204 ] || die "가입 링크 요청이 실패했습니다."
TOKEN=''
for _ in $(seq 1 20); do
  TOKEN=$(grep -F "($EMAIL)" "$LOG" 2>/dev/null | sed -n 's/.*token=\([A-Za-z0-9_-]*\).*/\1/p' | tail -1) || true
  [ -z "$TOKEN" ] || break
  sleep 0.5
done
[ -n "$TOKEN" ] || die "가입 링크를 로그에서 찾지 못했습니다."
BODY='{"token":"'$TOKEN'","password":"'$PASSWORD'","nickname":"수인","language":"KO","timeZone":"Asia/Seoul","currency":"KRW","unitSystem":"KM_PER_L"}'
CODE=$(send /api/users "$BODY")
[ "$CODE" = 201 ] || die "계정을 만들지 못했습니다."

echo "▶ 앱 시험 ($DEVICE)"
rm -rf build/ios-test.xcresult
TEST_RUNNER_ODOLOG_TEST_SERVER=$SERVER TEST_RUNNER_ODOLOG_TEST_LOG=$PWD/$LOG TEST_RUNNER_ODOLOG_TEST_EMAIL=$EMAIL TEST_RUNNER_ODOLOG_TEST_PASSWORD=$PASSWORD \
  xcodebuild test -project ios/OdoLog.xcodeproj -scheme OdoLog -destination "platform=iOS Simulator,name=$DEVICE" \
  -resultBundlePath build/ios-test.xcresult "$@" >"$WORK/test.log" 2>&1 && OK=1 || OK=0
grep -E "Test Case.*(passed|failed)|error:|XCTAssert" "$WORK/test.log" | sed -E "s/^.*(Test Case '-\[OdoLogUITests\.OdoLogUITests )/  /" | sort -u || true
[ "$OK" = 1 ] || { cp "$WORK/test.log" build/ios-test.log; die "실패했습니다. 자세히: build/ios-test.log"; }
printf '\n\033[32m✓ 통과\033[0m   사진: open build/ios-test.xcresult\n'
