import assert from 'node:assert/strict'
import {openOffice} from './sqlite.mjs'
import {officeBot} from './telegram.mjs'
import {worker} from './codex.mjs'
import {bridge} from './codex-server.mjs'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {once} from 'node:events'
const db=openOffice(':memory:'),bot=officeBot(db,55)
let seq=0,calls=[]
const send=text=>bot.receive({update_id:++seq,message:{chat:{type:'private',id:12},from:{id:12},text}})
send('/start '+bot.key);bot.heartbeat()
send('과거 업무')
const run=async message=>{
 calls.push(message)
 if(message==='실패')throw Error('429 private')
 if(message==='발송')return {state:'확인 대기',text:'초안'}
 return {state:'완료',text:'답변'}
}
const w=worker(db,run)
send('번역')
await Promise.all([w.tick(),w.tick()])
assert.deepEqual(calls,['번역'])
assert.match(bot.notices()[0].msg.text,/답변/)
bot.notices()[0].ack()
send('오늘 일정 알려줘');await w.tick()
assert.equal(calls.length,1)
send('발송');await w.tick()
assert.ok(bot.notices().some(m=>m.msg.reply_markup))
send('실패');await w.tick()
assert.match(bot.rows()[0].result,/한도/)
assert.ok(!bot.rows()[0].result.includes('private'))
const port=28481,server=bridge(()=>w,port)
server.listen(port,'127.0.0.1')
await once(server,'listening')
try{
 const body=JSON.stringify({id:'pc-'+crypto.randomUUID(),message:'PC 업무'})
 const post=origin=>fetch('http://127.0.0.1:'+port+'/alex',{method:'POST',headers:{origin,'content-type':'application/json','x-office':'1'},body})
 assert.equal((await post('https://example.com')).status,403)
 const request=async()=>await (await post('http://127.0.0.1:4180')).json()
 assert.equal((await request()).number,6)
 assert.equal((await request()).number,6)
 await worker(db,run).tick()
 assert.deepEqual(calls,['번역','발송','실패','PC 업무'])
 assert.equal(bot.rows()[0].state,'완료')
}finally{server.close()}
for(const [,code] of readFileSync('worker/telegram-panel.html','utf8').matchAll(/<script>([^]*?)<\/script>/g))new Script(code)
console.log('Codex queue, restart, approvals, timeout/error privacy, PC/Telegram delivery and dedup OK')
