import {openOffice} from './sqlite.mjs'
import {mkdirSync} from 'node:fs'
import {randomUUID,randomBytes} from 'node:crypto'
import {pathToFileURL} from 'node:url'
export function live(db){
 const q=(sql,...params)=>db.prepare(sql).bind(...params)
 q("CREATE TABLE IF NOT EXISTS delivery(number INTEGER PRIMARY KEY, run TEXT UNIQUE, result TEXT DEFAULT '')").run()
 q("CREATE TABLE IF NOT EXISTS checked(id INTEGER PRIMARY KEY, at INTEGER)").run()
 const query=" FROM delivery d JOIN alex_requests a USING(number) LEFT JOIN work w ON w.staff='Alex' AND w.run=d.run WHERE a.owner='local'"
 return {
  enqueue(n){q('INSERT OR IGNORE INTO delivery(number,run) VALUES(?,?)',n,randomUUID()).run()},
  status(){return {checked:q('SELECT at FROM checked WHERE id=1').first()?.at||0,items:q("SELECT d.number,w.state,w.at,d.result"+query+" ORDER BY d.number DESC LIMIT 10").all().results}},
  check(){
   q('INSERT OR REPLACE INTO checked VALUES(1,?)',Date.now()).run()
   return q("SELECT d.number,a.kind,a.team,a.message,w.state"+query+" AND (w.state IS NULL OR (w.state IN ('시작','진행 중') AND w.at<?)) ORDER BY d.number LIMIT 5",Date.now()-600000).all().results
  },
  update(n,state,result=''){
   if(!['시작','진행 중','완료','보류','오류','확인 대기'].includes(state)||result.length>1500)throw Error('상태 또는 결과 확인 필요')
   q('BEGIN IMMEDIATE').run()
   try{
    const item=q("SELECT d.run,w.state"+query+" AND d.number=?",n).first()
    if(!item||(!item.state)!==(state==='시작')||['완료','오류'].includes(item.state))throw Error('상태 변경 불가')
    q("INSERT OR REPLACE INTO work VALUES('Alex',?,?,?)",item.run,state,Date.now()).run()
    q('UPDATE delivery SET result=? WHERE number=?',result,n).run()
    if(q("SELECT 1 FROM sqlite_master WHERE type='table' AND name='tg_jobs'").first()){
     const tg=q('SELECT * FROM tg_jobs WHERE number=?',n).first()
     if(tg){
      if(state==='확인 대기'&&!result.trim())throw Error('결재할 초안 필요')
      if(state==='완료'&&item.state==='확인 대기'&&tg.decision!=='승인')throw Error('승인 확인 필요')
      if(state==='확인 대기')q('UPDATE tg_jobs SET rev=?,decision=NULL,decided=NULL WHERE number=?',randomBytes(12).toString('hex'),n).run()
     }
    }
    q('COMMIT').run()
   }catch(e){q('ROLLBACK').run();throw e}
   return {number:n,state}
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077)
 mkdirSync('.local',{recursive:true})
 const api=live(openOffice('.local/office.sqlite'))
 const [cmd,n,state,result]=process.argv.slice(2)
 console.log(JSON.stringify(cmd==='check'?api.check():cmd==='status'?api.status():cmd==='update'?api.update(Number(n),state,result):null))
}
