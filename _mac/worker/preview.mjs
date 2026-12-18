import {acceptReply} from './pc-replies.mjs'
import {panel} from './telegram-panel.mjs'
import {createServer} from 'node:http'
import {mkdirSync,readFileSync,existsSync,statSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
process.umask(0o077)
mkdirSync('.local',{recursive:true,mode:0o700})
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
   return res.end(readFileSync('../index.html','utf8').replace('<div class="deskTop">',()=>readFileSync('worker/telegram-panel.html','utf8')+'<div class="deskTop">').replace('<title>','<meta name="office-agenda" content="local"><title>'))
  }
  if(path==='/status'&&req.method==='GET'){
   const db=existsSync('.local/office.sqlite')?new DatabaseSync('.local/office.sqlite',{readOnly:true}):null
   try{
    const rows=db?.prepare('SELECT staff,state,at FROM work ORDER BY at DESC').all()??[]
    return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({now:Date.now(),rows}))
   }finally{db?.close()}
  }
  if(path==='/alex-chrome.zip'&&req.method==='GET'){
   res.setHeader('Content-Type','application/zip')
   return res.end(readFileSync('../alex-chrome.zip'))
  }
  if(path!=='/agenda'||req.method!=='POST'||req.headers.origin!==origin||req.headers['x-office']!=='1'||!['0','1'].includes(req.headers['x-day']))return res.writeHead(403).end()
  const day=new Date(Date.now()+32400000+Number(req.headers['x-day'])*86400000).toISOString().slice(0,10)
  res.setHeader('Content-Type','application/json')
  const cache='.local/mac-agenda-'+day+'.json'
  if(existsSync(cache)){
   const time=statSync(cache).mtimeMs
   const items=JSON.parse(readFileSync(cache,'utf8'))
   const checked=Date.now()-time>45000?new Date(time+32400000).toISOString().slice(5,16).replace('T',' '):null
   return res.end(JSON.stringify({day,items,checked,mac:true}))
  }
  res.writeHead(503).end(JSON.stringify({mac:true}))
 }catch{res.writeHead(503).end('{}')}
}).listen(4180,'127.0.0.1',()=>console.log(origin))
