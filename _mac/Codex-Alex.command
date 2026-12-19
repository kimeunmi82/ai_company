#!/bin/zsh
set -eu
umask 077
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
sh worker/calendar-build.sh || echo '캘린더 준비 실패 · Calendar-Sync.command를 확인하세요.'
exec node worker/codex-server.mjs
