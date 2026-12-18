#!/bin/zsh
set -eu
umask 077
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! curl -fsS -o /dev/null http://127.0.0.1:4180/tg; then
 node worker/preview.mjs &
 server=$!
 trap 'kill "$server" 2>/dev/null || true' EXIT
fi
echo 'Alex 전용 봇 토큰을 입력하고 Return을 누르세요. 화면에 표시되거나 파일로 저장되지 않습니다.'
read -rs token
echo
print -rn -- "$token" | node worker/telegram.mjs
unset token
