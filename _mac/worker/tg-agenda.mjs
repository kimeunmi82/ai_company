import {lookup} from './agenda-query.mjs'
import {pathToFileURL} from 'node:url'
import {openOffice} from './sqlite.mjs'
import {live} from './live.mjs'
export function agendaAnswer(message,now,source){
 const answer=lookup(message,now,source)
 return answer?.draft?null:answer
}
export function autoAgenda(db,bot,now=Date.now(),source){
 const pending=db.prepare(`SELECT j.number,a.message,a.created_at FROM tg_jobs j JOIN alex_requests a USING(number) JOIN delivery d USING(number)
 JOIN tg_config c ON c.bot=j.bot LEFT JOIN work w ON w.run=d.run AND w.staff='Alex'
 WHERE j.bot=? AND c.owner IS NOT NULL AND a.owner='local' AND w.state IS NULL AND a.created_at>=?`).bind(bot,now-86400000).all().results
 for(const row of pending){
  const answer=agendaAnswer(row.message,row.created_at,source)
  if(!answer)continue
  const api=live(db)
  try{api.update(row.number,'시작')}catch(e){if(e.message==='상태 변경 불가')continue;throw e}
  api.update(row.number,answer.state,answer.text)
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const db=openOffice('.local/office.sqlite')
 const tick=()=>{
  const bots=db.prepare('SELECT bot FROM tg_config WHERE owner IS NOT NULL AND seen>?').bind(Date.now()-90000).all().results
  if(bots.length!==1)process.exit(0)
  autoAgenda(db,bots[0].bot)
 }
 tick();setInterval(tick,3000)
}
