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
 const menu='대표님, 업무 내용을 메시지로 보내 주세요.\n/status 최근 업무\n/pending 결재 대기\n/help 사용법\n결재는 표시된 초안에만 적용되며 게시·발송·일정 변경은 자동 실행되지 않습니다.'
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
  return 'Alex 요청 #'+n+' 접수 · 처리 대기'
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
async function main(){
 process.umask(0o077)
 const token=readFileSync(0,'utf8').trim()
 if(!/^\d+:[A-Za-z0-9_-]{25,}$/.test(token))throw Error('token')
 async function call(name,params={}){
  const response=await fetch('https://api.telegram.org/bot'+token+'/'+name,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(22000)})
  const data=await response.json()
  if(!data.ok)throw Error(String(data.error_code))
  return data.result
 }
 const me=await call('getMe')
 if((await call('getWebhookInfo')).url){console.log('이미 다른 서비스에서 사용 중인 봇입니다. 전용 봇을 사용하세요.');return}
 mkdirSync('.local',{recursive:true})
 const db=openOffice('.local/office.sqlite'),bot=officeBot(db,me.id),pc=replies(db)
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
   await pc.flush(me.id,bot.config().owner,send)
   if(bot.config().owner)for(const item of bot.notices()){await send(item.msg);item.ack()}
  }catch(e){
   if(['401','409'].includes(e.message)){console.log('인증 오류 또는 중복 실행입니다. 토큰과 실행 창을 확인하세요.');return}
   console.log('연결 또는 처리 오류 · 10초 뒤 다시 확인합니다.');await wait(10000)
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('시작 실패 · 봇 토큰과 인터넷 연결을 확인하세요.');process.exitCode=1})
