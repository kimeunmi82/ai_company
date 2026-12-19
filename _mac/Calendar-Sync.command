#!/bin/zsh
set -eu
cd "$(dirname "$0")"
umask 077
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ -f "$HOME/Library/LaunchAgents/local.aioffice.web.plist" ]]; then
 cd "$HOME/Library/Application Support/AI OFFICE"
fi
sh worker/calendar-build.sh
if [[ "${1:-}" == --select ]]; then rm -f .local/business-calendar; fi
if [[ ! -s .local/calendar-id ]]; then
 echo 'Mac 캘린더에 동기화한 업무용 Google 기본 캘린더의 이메일을 입력하세요. 건너뛰려면 Return을 누르세요.'
 IFS= read -r account
 if [[ "$account" == *@* ]]; then print -r -- "$account" > .local/calendar-id; fi
fi
if ! .local/agenda-reader --connect; then
 echo "시스템 설정 → 개인정보 보호 및 보안 → 캘린더에서 터미널의 전체 접근 권한을 확인하세요. Mac 캘린더에서 기본 개인 캘린더와 업무용 Google 계정도 확인하세요."
 exit 1
fi
echo '앞으로 요청 시 Mac 캘린더에서 직접 조회합니다. 실시간 반영은 Mac 계정 동기화 상태에 따릅니다.'
if [[ -f "$HOME/Library/LaunchAgents/local.aioffice.web.plist" ]]; then exit 0; fi
if ! curl -fs -o /dev/null http://127.0.0.1:4180/; then exec node worker/preview.mjs; fi
