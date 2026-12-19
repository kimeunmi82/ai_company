// Stop a launchd worker when its native supervisor exits during an update.
if(process.env.ALEX_AGENT==='1'){
 const supervisor=process.ppid
 setInterval(()=>{if(process.ppid===1||process.ppid!==supervisor)process.exit(0)},1500).unref()
}
import {acceptReply} from './pc-replies.mjs'
import {panel} from './telegram-panel.mjs'
import {createServer} from 'node:http'
import {readFileSync,existsSync,mkdirSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {collect} from './agenda-query.mjs'
process.umask(0o077)
mkdirSync('.local',{recursive:true})
const pages=existsSync('pages/index.html')?'pages/':'../'
const host='127.0.0.1:4180', origin='http://'+host
createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Cross-Origin-Resource-Policy','same-origin')
 const path=req.url.split('?')[0]
 if(req.headers.host!==host)return res.writeHead(403).end()
 try{
  if(path==='/pc-reply')return await acceptReply(req,res)
  if(path==='/tg')return await panel(req,res,origin)
  if(req.method==='GET'&&['/','/index.html'].includes(path)){
   res.setHeader('Content-Type','text/html;charset=utf-8')
   return res.end(readFileSync(pages+'index.html','utf8').replace('<div class="deskTop">',()=>readFileSync('worker/telegram-panel.html','utf8')+'<div class="deskTop">').replace("connect-src 'self'","connect-src 'self' http://127.0.0.1:4181").replace('<title>','<meta name="office-agenda" content="local"><title>'))
  }
  if(path==='/status'&&req.method==='GET'){
   const db=existsSync('.local/office.sqlite')?new DatabaseSync('.local/office.sqlite',{readOnly:true}):null
   try{
    const rows=db?.prepare(`SELECT w.staff,w.state,w.at,substr(a.message,1,240) AS task,d.number FROM work w LEFT JOIN delivery d ON w.run=d.run LEFT JOIN alex_requests a ON a.number=d.number AND a.owner='local' ORDER BY w.at DESC`).all()??[]
    return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({now:Date.now(),rows}))
   }finally{db?.close()}
  }
  if(path==='/alex-chrome.zip'&&req.method==='GET'){
   res.setHeader('Content-Type','application/zip')
   return res.end(readFileSync(pages+'alex-chrome.zip'))
  }
  if(path!=='/agenda'||req.method!=='POST'||req.headers.origin!==origin||req.headers['x-office']!=='1'||!/^-?\d{1,4}$/.test(req.headers['x-day']||'')||Math.abs(Number(req.headers['x-day']))>3650)return res.writeHead(403).end()
  const day=new Date(Date.now()+32400000+Number(req.headers['x-day'])*86400000).toISOString().slice(0,10)
  res.setHeader('Content-Type','application/json')
  const {items,missing,error}=collect({days:[day],kinds:['개인','업무']})
  if(missing.length===2)return res.writeHead(503).end(JSON.stringify({error:error||'캘린더 연결을 확인하세요.'}))
  return res.end(JSON.stringify({day,items,missing}))
 }catch{res.writeHead(503).end('{}')}
}).listen(4180,'127.0.0.1',()=>console.log(origin))
