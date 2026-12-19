#!/bin/zsh
set -eu
umask 077
if [[ -f "$HOME/Library/LaunchAgents/local.aioffice.web.plist" ]]; then
 echo 'Alex 자동 실행이 등록되어 있습니다. Alex-Auto.command에서 상태를 확인하세요.'
 exit 0
fi
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
sh worker/calendar-build.sh || echo '캘린더 준비 실패 · Calendar-Sync.command를 확인하세요.'
if ! curl --max-time 3 -fs -o /dev/null http://127.0.0.1:4180/tg; then
 node worker/preview.mjs &
 server=$!

fi
cleanup_alex(){
 if [[ -n "${server:-}" ]]; then kill "$server" 2>/dev/null || true; fi
 if [[ -n "${runner:-}" ]]; then kill "$runner" 2>/dev/null || true; fi
}
trap cleanup_alex EXIT
if ! curl -fs --max-time 2 -H 'Origin: http://127.0.0.1:4180' http://127.0.0.1:4181/alex >/dev/null 2>&1; then
 node worker/codex-server.mjs </dev/null &
 runner=$!
fi
for attempt in 1 2 3; do
 echo 'Alex 전용 봇 API 토큰을 붙여넣고 Return을 누르세요. 입력은 표시되지 않습니다.'
 IFS= read -rs token
 echo
 result=0
 print -rn -- "$token" | node worker/telegram.mjs || result=$?
 unset token
 if [[ "$result" != 2 ]]; then exit "$result"; fi
done
echo '입력을 중단했습니다. BotFather에서 토큰을 확인한 뒤 다시 실행하세요.'
exit 2
