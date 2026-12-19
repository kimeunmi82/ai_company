// Stop a launchd worker when its native supervisor exits during an update.
if(process.env.ALEX_AGENT==='1'){
 const supervisor=process.ppid
 setInterval(()=>{if(process.ppid===1||process.ppid!==supervisor)process.exit(0)},1500).unref()
}
import {autoAgenda} from './tg-agenda.mjs'
import {replies} from './pc-replies.mjs'
import {randomBytes} from 'node:crypto'
import {live} from './live.mjs'
import {openOffice} from './sqlite.mjs'
import {pathToFileURL} from 'node:url'
import {mkdirSync,readFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
export function officeBot(db,bot,now=Date.now){
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 q('PRAGMA busy_timeout=5000').first()
 const inbox=live(db)
 q('CREATE TABLE IF NOT EXISTS tg_config(bot INTEGER PRIMARY KEY, owner INTEGER, cursor INTEGER DEFAULT 0, seen INTEGER)').run()
 q('INSERT OR IGNORE INTO tg_config(bot) VALUES(?)',bot).run()
 q('CREATE TABLE IF NOT EXISTS tg_jobs(number INTEGER PRIMARY KEY, bot INTEGER, rev TEXT, decision TEXT, decided INTEGER, notice TEXT)').run()
 q('CREATE TABLE IF NOT EXISTS tg_history(rev TEXT PRIMARY KEY, number INTEGER, document TEXT, decision TEXT, decided INTEGER, owner INTEGER)').run()
 const config=()=>q('SELECT * FROM tg_config WHERE bot=?',bot).first()
 const jobs=`SELECT j.*,a.message,d.result,w.state,w.at FROM tg_jobs j JOIN alex_requests a USING(number) JOIN delivery d USING(number) LEFT JOIN work w ON w.run=d.run AND w.staff='Alex' WHERE j.bot=?`
 const key=randomBytes(12).toString('hex'),until=now()+600000
 const menu='대표님, 오늘 일정, 이번 주 업무 일정, 12/16 개인 일정, 이번 달 “회의” 일정처럼 요청하세요. Codex 연결 시 새 일반 업무는 자동 처리됩니다.\n/status 최근 업무\n/pending 결재 대기\n/help 사용법\n결재는 표시된 초안에만 적용되며 게시·발송·일정 변경은 자동 실행되지 않습니다.'
 const rows=()=>q(jobs+' ORDER BY j.number DESC',bot).all().results
 const summary=r=>'#'+r.number+' · '+(r.state||'접수')+(r.decision?' · 결재 '+r.decision:'')+'\n'+r.message.slice(0,100)
 function handle(u){
  const conf=config()
  if(!Number.isSafeInteger(u.update_id)||u.update_id<conf.cursor)return
  const cb=u.callback_query,m=cb?.message||u.message,user=cb?.from||m?.from,id=user?.id
  if(!Number.isSafeInteger(id)||user.is_bot||m?.chat?.type!=='private'||m.chat.id!==id||m.forward_origin||m.via_bot)return
  const text=m.text?.trim()||''
  if(!conf.owner){
   if(cb||now()>until||text!=='/start '+key)return
   q('UPDATE tg_config SET owner=? WHERE bot=? AND owner IS NULL',id,bot).run()
   return 'Alex 연결 완료\n'+menu
  }
  if(conf.owner!==id)return
  if(cb){
   const [,action,rev]=/^([ARY]):([a-f0-9]{24})$/.exec(cb.data||'')||[]
   const r=rev&&q(jobs+' AND j.rev=?',bot,rev).first()
   if(!r||r.decision||r.state!=='확인 대기'||!r.result)return '만료되었거나 이미 처리한 문서입니다.'
   const decision={A:'승인',R:'반려',Y:'수정 요청'}[action]
   q('INSERT INTO tg_history VALUES(?,?,?,?,?,?)',rev,r.number,r.result,decision,now(),id).run()
   q('UPDATE tg_jobs SET decision=?,decided=? WHERE bot=? AND rev=? AND decision IS NULL',decision,now(),bot,rev).run()
   return '#'+r.number+' '+decision+' 기록 완료 · 외부 실행 전'
  }
  if(!text)return '텍스트로 업무를 보내 주세요.'
  if(text==='/status'||text==='/pending'){
   const list=rows().filter(r=>text==='/status'||(r.state==='확인 대기'&&!r.decision))
   return list.slice(0,8).map(summary).join('\n\n')||'표시할 업무가 없습니다.'
  }
  if(text.startsWith('/'))return menu
  if(text.length>4000)return '4,000자 이내로 나눠 주세요.'
  const request='tg-'+bot+'-'+u.update_id
  q("INSERT OR IGNORE INTO alex_requests(owner,request_id,kind,team,message,created_at) VALUES('local',?,'업무 지시','Alex',?,?)",request,text,now()).run()
  const n=q("SELECT number FROM alex_requests WHERE owner='local' AND request_id=?",request).first().number
  inbox.enqueue(n)
  q('INSERT OR IGNORE INTO tg_jobs(number,bot) VALUES(?,?)',n,bot).run()
  return 'Alex 요청 #'+n+' 접수 · /status로 진행 확인'
 }
 function receive(u){
  q('BEGIN IMMEDIATE').run()
  try{
   const result=handle(u)
   q('UPDATE tg_config SET cursor=max(cursor,?) WHERE bot=?',u.update_id+1,bot).run()
   q('COMMIT').run();return result
  }catch(e){q('ROLLBACK').run();throw e}
 }
 function notices(){
  const out=[]
  for(const r of rows()){
   if(!['확인 대기','완료','오류','보류'].includes(r.state))continue
   const mark=r.state+'-'+r.at+'-'+(r.rev||'')
   if(r.notice===mark)continue
   const msg={text:summary(r)+'\n\n'+(r.result||'상세 결과 없음')}
   if(r.state==='확인 대기'&&r.result&&r.rev&&!r.decision){
    msg.text+='\n\n이 문안에 대한 결재만 기록합니다.'
    msg.reply_markup={inline_keyboard:[['승인','수정 요청','반려'].map((text,i)=>({text,callback_data:'AYR'[i]+':'+r.rev}))]}
   }
   out.push({msg,ack:()=>q('UPDATE tg_jobs SET notice=? WHERE number=?',mark,r.number).run()})
  }
  return out
 }
 return {receive,notices,config,key,until,rows,heartbeat:()=>q('UPDATE tg_config SET seen=? WHERE bot=?',now(),bot).run()}
}
export function startupError(e){
 const code=e.cause?.code||e.code
 if(e.message==='token')return '토큰 형식 오류 · BotFather가 발급한 숫자와 콜론을 포함한 토큰 한 줄만 입력하세요. /start 인증코드나 연결 주소는 사용할 수 없습니다.'
 if(['401','404'].includes(e.message))return '봇 인증 실패 · BotFather에서 해당 봇의 현재 API 토큰을 확인하세요.'
 if(e.message==='409')return '중복 실행 · 같은 봇을 실행 중인 다른 터미널을 확인하세요.'
 if(e.message==='429')return '텔레그램 요청 제한 · 잠시 뒤 다시 실행하세요.'
 if(e.name==='TimeoutError'||code==='UND_ERR_CONNECT_TIMEOUT'||code==='ETIMEDOUT')return '텔레그램 연결 시간 초과'
 if(['ENOTFOUND','EAI_AGAIN'].includes(code))return '텔레그램 서버 주소 조회 실패 · 네트워크 설정을 확인하세요.'
 if(/CERT|TLS|SSL/.test(code||''))return '보안 연결 실패 · Mac 날짜 및 네트워크 인증서를 확인하세요.'
 if(code==='ERR_SQLITE_ERROR'||code==='SQLITE_BUSY')return 'Mac 업무 데이터베이스를 열 수 없습니다. 파일 권한과 중복 실행을 확인하세요.'
 if(['EACCES','EPERM','EROFS','ENOENT'].includes(code))return '로컬 파일 접근 실패 · 원래 AI OFFICE 폴더에서 실행하고 터미널의 문서 폴더 접근 권한을 확인하세요.'
 if(/^5\d\d$/.test(e.message))return '텔레그램 서버 응답 오류'
 if(e.name==='SyntaxError')return '텔레그램 응답 형식 오류 · 네트워크 로그인 화면이 있는지 확인하세요.'
 return '통신 또는 처리 실패 · 표시된 단계만 알려 주세요. 토큰은 보내지 마세요.'
}
export async function startupCheck(call,name,delay=wait){
 const label=name==='getMe'?'봇 인증':'봇 수신 방식 확인'
 for(let attempt=1;;attempt++){
  try{return await call(name)}
  catch(e){
   const retry=e.name==='TimeoutError'||e.name==='TypeError'||/^5\d\d$/.test(e.message)
   if(!retry||attempt>=3)throw e
   console.log(label+' · '+startupError(e)+' · 재시도 '+attempt+'/2')
   await delay(attempt*2000)
  }
 }
}
let stage='토큰 입력'
async function main(){
 process.umask(0o077)
 const token=readFileSync(0,'utf8').trim().replace(/[\u200b-\u200d\ufeff]/g,'')
 if(!/^\d+:[A-Za-z0-9_-]{25,}$/.test(token))throw Error('token')
 async function call(name,params={}){
  const response=await fetch('https://api.telegram.org/bot'+token+'/'+name,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(22000)})
  if(!response.ok)throw Error(String(response.status))
  const data=await response.json()
  if(!data.ok)throw Error(String(data.error_code))
  return data.result
 }
 stage='봇 인증';console.log('텔레그램 봇 인증 확인 중…')
 const me=await startupCheck(call,'getMe')
 stage='봇 수신 방식 확인'
 if((await startupCheck(call,'getWebhookInfo')).url){console.log('이미 다른 서비스에서 사용 중인 봇입니다. 전용 봇을 사용하세요.');return}
 stage='Mac 업무 데이터베이스 연결'
 mkdirSync('.local',{recursive:true})
 const db=openOffice('.local/office.sqlite'),bot=officeBot(db,me.id),pc=replies(db)
 if(process.env.ALEX_AGENT==='1'&&!bot.config().owner)throw Error('pairing')
 console.log('Alex · @'+me.username)
 if(!bot.config().owner)console.log('10분 안에 본인의 텔레그램에서 아래 링크를 열고 시작을 누르세요. 링크를 공유하지 마세요.\nhttps://t.me/'+me.username+'?start='+bot.key)
 else console.log('등록된 대표님 개인 대화와 연결했습니다.')
 const send=msg=>call('sendMessage',{chat_id:bot.config().owner,protect_content:true,link_preview_options:{is_disabled:true},...msg})
 for(;;){
  if(!bot.config().owner&&Date.now()>bot.until){console.log('연결 시간 만료 · 다시 실행하세요.');return}
  try{
   const updates=await call('getUpdates',{offset:bot.config().cursor,timeout:5,allowed_updates:['message','callback_query']})
   bot.heartbeat()
   for(const u of updates){
    const result=bot.receive(u)
    if(u.callback_query)await call('answerCallbackQuery',{callback_query_id:u.callback_query.id,text:result||'권한이 없거나 처리한 요청입니다.'}).catch(()=>{})
    if(result)await send({text:result})
   }
   autoAgenda(db,me.id)
   await pc.flush(me.id,bot.config().owner,send)
   if(bot.config().owner)for(const item of bot.notices()){await send(item.msg);item.ack()}
  }catch(e){
   if(['401','409'].includes(e.message)){console.log(startupError(e));return}
   console.log('연결 또는 처리 오류 · 10초 뒤 다시 확인합니다.');await wait(10000)
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(stage+' · '+startupError(e));process.exitCode=e.message==='token'||['401','404'].includes(e.message)?2:1})
