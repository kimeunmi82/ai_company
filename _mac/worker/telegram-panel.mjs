import {openOffice} from './sqlite.mjs'
import {live} from './live.mjs'
let db,api
export async function panel(req,res,origin){
 if(!db){db=openOffice('.local/office.sqlite');api=live(db)}
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 res.setHeader('Content-Type','application/json')
 const active=q("SELECT 1 FROM sqlite_master WHERE type='table' AND name='tg_config'").first()&&q('SELECT bot,seen FROM tg_config WHERE owner IS NOT NULL ORDER BY seen DESC LIMIT 1').first()
 if(!active)return res.writeHead(req.method==='GET'?200:409).end('{"jobs":[],"paired":false}')
 const select="SELECT j.number,j.decision,a.message,a.created_at,CASE WHEN a.request_id LIKE 'tg-%' THEN 'telegram' ELSE 'pc' END AS channel,d.result,w.at,w.state FROM tg_jobs j JOIN alex_requests a USING(number) JOIN delivery d USING(number) LEFT JOIN work w ON w.run=d.run AND w.staff='Alex' WHERE j.bot=?"
 if(req.method==='GET'){
  const jobs=q(select+" ORDER BY (coalesce(w.state,'') IN ('완료','오류')),j.number DESC LIMIT 100",active.bot).all().results
  return res.end(JSON.stringify({paired:true,online:Date.now()-active.seen<30000,jobs}))
 }
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-office']!=='1'||req.headers['content-type']!=='application/json')return res.writeHead(403).end()
 let body=''
 req.setEncoding('utf8')
 for await(const part of req){body+=part;if(body.length>10000)return res.writeHead(413).end()}
 try{
  const {number,state,result,at,decision}=JSON.parse(body)
  if(!Number.isSafeInteger(number)||!['확인 대기','보류','오류','완료'].includes(state)||typeof result!=='string'||!result.trim()||result.length>1500)throw Error()
  const row=q(select+' AND j.number=?',active.bot,number).first()
  if(!row||row.at!==at||row.decision!==decision)throw Error()
  if(!row.state)api.update(number,'시작')
  api.update(number,state,result)
  res.end('{"queued":true}')
 }catch{res.writeHead(409).end('{}')}
}
