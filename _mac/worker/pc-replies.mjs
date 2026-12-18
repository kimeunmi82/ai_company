import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {openOffice} from './sqlite.mjs'
const key=JSON.parse(readFileSync(new URL('../alex-chrome/manifest.json',import.meta.url))).key
export const origin='chrome-extension://'+createHash('sha256').update(Buffer.from(key,'base64')).digest('hex').slice(0,32).replace(/./g,x=>String.fromCharCode(97+parseInt(x,16)))
export function replies(db){
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 q('PRAGMA busy_timeout=5000').first()
 q('CREATE TABLE IF NOT EXISTS pc_replies(id TEXT PRIMARY KEY,bot INTEGER,owner INTEGER,body TEXT,part INTEGER DEFAULT 0,added INTEGER,sent INTEGER)').run()
 function add({id,body}){
  if(typeof id!=='string'||!/^pc-[0-9a-f-]{36}$/.test(id)||typeof body!=='string'||!body.trim()||body.length>500000)return 400
  if(q('SELECT 1 FROM pc_replies WHERE id=?',id).first())return 200
  if(!q("SELECT 1 FROM sqlite_master WHERE name='tg_config'").first())return 503
  const targets=q('SELECT bot,owner FROM tg_config WHERE owner IS NOT NULL').all().results
  if(targets.length!==1)return 503
  const {bot,owner}=targets[0]
  q('INSERT OR IGNORE INTO pc_replies(id,bot,owner,body,added) VALUES(?,?,?,?,?)',id,bot,owner,body,Date.now()).run()
  return 202
 }
 async function flush(bot,owner,send){
  if(!owner)return
  const item=q('SELECT * FROM pc_replies WHERE bot=? AND owner=? AND sent IS NULL ORDER BY added,rowid LIMIT 1',bot,owner).first()
  if(!item)return
  const parts=item.body.match(/[\s\S]{1,1900}/gu)
  for(let i=item.part;i<parts.length;i++){
   if(i!==item.part)await new Promise(r=>setTimeout(r,1100))
   const mark=parts.length>1?' '+(i+1)+'/'+parts.length:''
   const result=await send({text:'Alex · PC 업무 답변 #'+item.id.slice(3,11)+mark+'\n\n'+parts[i]})
   if(!result?.message_id)throw Error('전송 확인 실패')
   const done=i===parts.length-1
   q("UPDATE pc_replies SET part=?,sent=?,body=CASE WHEN ? THEN '' ELSE body END WHERE id=?",i+1,done?Date.now():null,Number(done),item.id).run()
   if(i>=item.part+2)break
  }
 }
 return {add,flush}
}
let queue
export async function acceptReply(req,res){
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return res.writeHead(403).end()
 let data=''
 req.setEncoding('utf8')
 for await(const s of req){data+=s;if(data.length>3100000)return res.writeHead(413).end()}
 queue??=replies(openOffice('.local/office.sqlite'))
 const code=queue.add(JSON.parse(data))
 res.writeHead(code).end()
}
