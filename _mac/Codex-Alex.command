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
exec node worker/codex-server.mjs
