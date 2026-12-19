// Stop a launchd worker when its native supervisor exits during an update.
if(process.env.ALEX_AGENT==='1'){
 const supervisor=process.ppid
 setInterval(()=>{if(process.ppid===1||process.ppid!==supervisor)process.exit(0)},1500).unref()
}
import {createServer} from 'node:http'
import {mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {openOffice} from './sqlite.mjs'
import {worker,generate,signedIn,failure} from './codex.mjs'
const origin='http://127.0.0.1:4180'
export function bridge(getWorker,port=4181){
 return createServer(async(req,res)=>{
  const end=(code,data={})=>res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
  if(req.headers.host!=='127.0.0.1:'+port||req.headers.origin!==origin||req.url!=='/alex')return end(403)
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Access-Control-Allow-Headers','Content-Type,X-Office')
  res.setHeader('Access-Control-Allow-Methods','GET,POST')
  if(req.method==='OPTIONS')return end(204)
  const app=getWorker()
  if(req.method==='GET')return end(200,{ready:!!app})
  if(req.method!=='POST'||req.headers['x-office']!=='1'||req.headers['content-type']!=='application/json')return end(403)
  if(!app)return end(503)
  try{
   let body=''
   req.setEncoding('utf8')
   for await(const chunk of req){body+=chunk;if(body.length>25000)return end(413)}
   const {id,message}=JSON.parse(body)
   end(202,{number:app.submit(id,message)})
  }catch(e){end(e.message==='offline'?503:400)}
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077)
 let active
 const server=bridge(()=>active)
 server.on('error',e=>console.error(e.code==='EADDRINUSE'?'4181 포트 사용 중 · 기존 Codex-Alex 창을 확인하세요.':'로컬 연결 실패'))
 server.listen(4181,'127.0.0.1',async()=>{
  try{
   if(!signedIn()){console.error('ChatGPT 앱의 Codex 로그인을 확인한 후 다시 실행하세요.');server.close();return}
   mkdirSync('.local',{recursive:true})
   const app=worker(openOffice('.local/office.sqlite'))
   console.log('ChatGPT 로그인 확인 · Codex 응답 테스트 중…')
   const probe=await generate('연결 점검입니다. 완료 상태로 ALEX_OK만 답하세요.')
   if(probe.state!=='완료'||!probe.text.includes('ALEX_OK'))throw Error('probe')
   active=app
   console.log('Alex · Codex 연결 완료 · 이 창을 열어 두세요. Telegram-Alex 실행 중 새 지시를 자동 처리합니다.')
   async function poll(){
    try{await active.tick()}catch{console.error('업무함 확인 실패 · 잠시 뒤 다시 확인합니다.')}
    setTimeout(poll,1500)
   }
   poll()
  }catch(e){console.error(failure(e));server.close()}
 })
}
