import {existsSync,mkdirSync,copyFileSync,writeFileSync,chmodSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {DatabaseSync,backup} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
const modes=['web','telegram','codex']
const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function plist(root,mode){
 if(!modes.includes(mode))throw Error('mode')
 return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>local.aioffice.${mode}</string>
<key>ProgramArguments</key><array><string>${xml(root)}/Alex.app/Contents/MacOS/Alex</string><string>${mode}</string></array>
<key>WorkingDirectory</key><string>${xml(root)}</string>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>45</integer>
<key>ProcessType</key><string>Background</string>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string><key>ALEX_AGENT</key><string>1</string></dict>
</dict></plist>\n`
}
export async function installFiles(src,root){
 for(const d of ['.local','pages','worker','alex-chrome','drizzle','agents'])mkdirSync(join(root,d),{recursive:true,mode:0o700})
 const assets=existsSync(join(src,'pages/index.html'))?'pages':'..'
 for(const file of ['index.html','alex-chrome.zip'])copyFileSync(join(src,assets,file),join(root,'pages',file))
 for(const file of ['alex-chrome/manifest.json','drizzle/0000_alex_requests.sql',...['agenda-query.mjs','calendar-reader.m','calendar-info.plist','calendar-build.sh','codex.mjs','codex-server.mjs','live.mjs','pc-replies.mjs','preview.mjs','sqlite.mjs','telegram-panel.html','telegram-panel.mjs','telegram.mjs','tg-agenda.mjs'].map(f=>'worker/'+f)])copyFileSync(join(src,file),join(root,file))
 for(const file of ['calendar-id','business-calendar']){
  const from=join(src,'.local',file)
  if(existsSync(from)&&!existsSync(join(root,'.local',file)))copyFileSync(from,join(root,'.local',file))
 }
 const dest=join(root,'.local/office.sqlite')
 if(!existsSync(dest)){
  const db=new DatabaseSync(join(src,'.local/office.sqlite'),{readOnly:true})
  try{await backup(db,dest);chmodSync(dest,0o600)}finally{db.close()}
 }
 for(const mode of modes)writeFileSync(join(root,'agents/local.aioffice.'+mode+'.plist'),plist(root,mode),{mode:0o600})
}
export async function validate(root,token){
 if(!/^\d+:[a-zA-Z0-9_-]{25,}$/.test(token))throw Error('토큰 형식을 확인하세요.')
 const db=new DatabaseSync(join(root,'.local/office.sqlite'),{readOnly:true})
 try{
  const rows=db.prepare('SELECT bot FROM tg_config WHERE owner IS NOT NULL').all()
  if(rows.length!==1||String(rows[0].bot)!==token.split(':')[0])throw Error('기존에 연결된 대표님 전용 봇의 토큰을 입력하세요.')
 }finally{db.close()}
 const res=await fetch('https://api.telegram.org/bot'+token+'/getMe',{signal:AbortSignal.timeout(15000),redirect:'error'})
 if(!res.ok||String((await res.json()).result?.id)!==token.split(':')[0])throw Error('봇 인증 실패')
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 process.umask(0o077)
 const root=join(homedir(),'Library/Application Support/AI OFFICE')
 if(process.argv[2]==='verify'){
  let token=''
  for await(const part of process.stdin)token+=part
  try{await validate(existsSync(join(root,'.local/office.sqlite'))?root:process.cwd(),token)}
  catch{console.error('기존 봇 토큰, 텔레그램 연결 및 인터넷 상태를 확인하세요.');process.exitCode=1}
 }else await installFiles(process.cwd(),root)
}
