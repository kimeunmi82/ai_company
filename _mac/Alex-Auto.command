#!/bin/zsh
set -eu
umask 077
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
root="$HOME/Library/Application Support/AI OFFICE"
agents="$HOME/Library/LaunchAgents"
app="$root/Alex.app"
bin="$app/Contents/MacOS/Alex"
domain="gui/$(id -u)"
jobs=(web codex telegram)
stop_alex_jobs(){
 for job in $jobs; do
  label="local.aioffice.$job"
  if launchctl print "$domain/$label" >/dev/null 2>&1; then launchctl bootout "$domain/$label"; fi
  rm -f "$agents/$label.plist"
 done
 # A previous launcher may have exited while its Node child still owns a port.
 # Only retire this user's orphaned workers in the installed Alex directory.
 local pid cmd parent
 for pid in $(pgrep -u "$(id -u)" -x node || true); do
  parent=$(ps -p "$pid" -o ppid= | tr -d ' ') || continue
  [[ "$parent" == 1 ]] || continue
  cmd=$(ps -p "$pid" -o command=) || continue
  case "$cmd" in
   "/opt/homebrew/bin/node worker/preview.mjs"|"/usr/local/bin/node worker/preview.mjs"|"/opt/homebrew/bin/node worker/codex-server.mjs"|"/usr/local/bin/node worker/codex-server.mjs"|"/opt/homebrew/bin/node worker/telegram.mjs"|"/usr/local/bin/node worker/telegram.mjs") ;;
   *) continue;;
  esac
  lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | grep -Fxq "n$root" || continue
  kill -TERM "$pid" 2>/dev/null || true
 done
}
alex_status(){
 for job in $jobs; do
  if launchctl print "$domain/local.aioffice.$job" 2>/dev/null | grep -q 'state = running'; then echo "$job · 실행 중"; else echo "$job · 중지 또는 재시작 대기"; fi
 done
 node worker/agent-status.mjs
}
action=${1:-install}
if [[ -e "$agents/local.aioffice.web.plist" && $# == 0 ]]; then
 echo '1 상태 확인   2 업데이트 및 재시작   3 토큰 변경   4 자동 실행 해제   5 해제 및 토큰 삭제'
 read -r choice
 case "$choice" in
  1) action=status;; 2) action=install;; 3) action=token;; 4) action=stop;; 5) action=forget;; *) exit 0;;
 esac
fi
case "$action" in
 status) alex_status; exit;;
 stop|forget)
  stop_alex_jobs
  if [[ "$action" == forget && -x "$bin" ]]; then "$bin" forget; echo '키체인 토큰 삭제 완료'; fi
  echo '자동 실행 해제 완료 · 업무 기록은 보관됩니다.'; exit;;
 install|token) ;;
 *) exit 2;;
esac
node -e 'if(+process.versions.node.split(".")[0]<24)process.exit(1)' || { echo 'Node.js 24 이상이 필요합니다.'; exit 1; }
if [[ ! -e "$agents/local.aioffice.web.plist" ]]; then
 for port in 4180 4181; do
  if lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
   echo '기존 Calendar-Sync, Telegram-Alex, Codex-Alex 실행 창에서 Control+C를 눌러 종료한 후 다시 실행하세요.'
   exit 1
  fi
 done
fi
if [[ ! -f .local/office.sqlite && ! -f "$root/.local/office.sqlite" ]]; then
 echo '먼저 Telegram-Alex.command에서 대표님 전용 봇 연결을 완료하세요.'; exit 1
fi
mkdir -p "$root" "$agents"
chmod 700 "$root"
stage=$(mktemp -d "$root/setup.XXXXXX")
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/Alex.app/Contents/MacOS"
cp worker/agent-info.plist "$stage/Alex.app/Contents/Info.plist"
clang -fobjc-arc -fblocks -framework Foundation -framework Security -framework EventKit worker/agent.m -o "$stage/Alex.app/Contents/MacOS/Alex"
codesign --force --sign - "$stage/Alex.app"
if [[ "$action" == token || ! -x "$bin" ]] || ! "$bin" check; then
 echo '기존 Alex 봇의 BotFather 토큰을 붙여넣고 Return을 누르세요. 입력은 화면에 표시되지 않습니다.'
 IFS= read -rs secret
 echo
 print -rn -- "$secret" | node worker/agent-setup.mjs verify
fi
stop_alex_jobs
if [[ ! -x "$bin" || worker/agent.m -nt "$bin" || worker/agent-info.plist -nt "$bin" ]]; then
 if [[ -d "$app" ]]; then mv "$app" "$stage/old.app"; fi
 mv "$stage/Alex.app" "$app"
fi
if [[ -n "${secret:-}" ]]; then
 print -rn -- "$secret" | "$bin" save || { echo '키체인에 토큰을 저장할 수 없습니다.'; exit 1; }
 unset secret
fi
"$bin" check || { echo '키체인 접근을 허용한 뒤 다시 실행하세요.'; exit 1; }
node worker/agent-setup.mjs
if [[ ! -s "$root/.local/calendar-id" ]]; then
 echo '업무용 Google 캘린더 이메일을 입력하세요. 건너뛰려면 Return을 누르세요.'
 IFS= read -r email
 if [[ "$email" == *@* ]]; then print -r -- "$email" > "$root/.local/calendar-id"; fi
fi
(cd "$root"; sh worker/calendar-build.sh; .local/agenda-reader --connect || echo '캘린더 권한을 확인하세요. 일반 업무는 계속 시작합니다.')
for job in $jobs; do
 label="local.aioffice.$job"
 plutil -lint "$root/agents/$label.plist"
 cp "$root/agents/$label.plist" "$agents/$label.plist"
 launchctl enable "$domain/$label"
 launchctl bootstrap "$domain" "$agents/$label.plist"
done
echo '로그인 자동 실행 등록 완료 · 연결 확인 중입니다. 캘린더 접근 요청이 뜨면 허용해 주세요.'
sleep 10
alex_status
echo '설정 창을 닫아도 됩니다. 나중에 이 파일을 다시 열면 상태 확인과 자동 실행 해제가 가능합니다.'
