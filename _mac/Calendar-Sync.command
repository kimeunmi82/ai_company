#!/bin/zsh
set -eu
cd "$(dirname "$0")"
umask 077
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
mkdir -p .local
if [[ ! -x .local/calendar-reader || worker/calendar-reader.m -nt .local/calendar-reader || worker/calendar-info.plist -nt .local/calendar-reader ]]; then
 clang -fobjc-arc -fblocks -framework Foundation -framework EventKit -Wl,-sectcreate,__TEXT,__info_plist,worker/calendar-info.plist worker/calendar-reader.m -o .local/calendar-reader
fi
if ! .local/calendar-reader --connect; then
 echo "시스템 설정 → 개인정보 보호 및 보안 → 캘린더에서 터미널의 전체 접근 권한을 확인하세요. NO_DEFAULT_CALENDAR라면 Mac 캘린더 설정에서 기본 캘린더를 지정하세요."
 exit 1
fi
if ! curl -fsS -o /dev/null http://127.0.0.1:4180/; then
 node worker/preview.mjs &
 server=$!
 trap 'kill "$server" 2>/dev/null || true' EXIT
fi
echo "오늘과 내일 일정 동기화 중 · 중지하려면 Control+C"
while true; do
 for offset in 0 1; do
  day=$(TZ=Asia/Seoul /bin/date -v+${offset}d +%F)
  if .local/calendar-reader "$day" > ".local/mac-agenda-$offset.tmp"; then
   mv ".local/mac-agenda-$offset.tmp" ".local/mac-agenda-$day.json"
  fi
 done
 find .local -maxdepth 1 -name 'mac-agenda-20??-??-??.json' -mtime +2 -delete
 sleep 15
done
