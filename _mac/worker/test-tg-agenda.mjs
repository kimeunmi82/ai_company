import {officeBot} from './telegram.mjs'
import {autoAgenda,agendaAnswer} from './tg-agenda.mjs'
import {openOffice} from './sqlite.mjs'
import assert from 'node:assert/strict'
const db=openOffice(':memory:'),bot=officeBot(db,10)
let n=0
const send=text=>bot.receive({update_id:++n,message:{chat:{type:'private',id:1},from:{id:1},text}})
send('/start '+bot.key)
send('오늘 일정 알려줘')
send('오늘 일정 추가해줘')
send('내일 개인 일정 확인')
const source=days=>{const start=Date.parse(days[0]+'T11:00:00+09:00');return {업무:[{title:'회의',start,end:start+10000}]}}
autoAgenda(db,10,Date.now(),source)
assert.equal(bot.notices().length,2)
for(const item of bot.notices())item.ack()
autoAgenda(db,10,Date.now(),source)
assert.equal(bot.notices().length,0)
const rows=bot.rows().reverse()
assert.match(rows[0].result,/11:00 업무 · 회의/)
assert.equal(rows[1].state,null)
assert.equal(rows[2].state,'보류')
assert.match(agendaAnswer('알렉스, 내일 일정 알려주세요!',Date.parse('2026-12-31T23:50:00+09:00'),source).text,/2027-01-01/)
console.log('schedule routing, unavailable sources, midnight, duplicate and edit checks OK')
import {lookup,plan} from './agenda-query.mjs'
import {worker} from './codex.mjs'
const now=Date.parse('2026-12-19T10:00:00+09:00')
const event=(day,title)=>({start:Date.parse(day+'T14:00:00+09:00'),end:Date.parse(day+'T15:00:00+09:00'),title})
const data=()=>({업무:[event('2026-12-16','인스타툰 소재 예시'),event('2026-12-18','회의'),event('2026-12-17','숨김')],개인:[event('2026-12-18','교회')]})
const answer=lookup('이번주 12/16, 12/18일 일정 확인해줘',now,data)
assert.match(answer.text,/14:00 업무 · 회의/)
assert.match(answer.text,/개인 · 교회/)
assert.doesNotMatch(answer.text,/숨김/)
assert.equal(plan('이번주 일정',now).days[0],'2026-12-14')
assert.equal(plan('다음 달 일정',now).days.at(-1),'2027-01-31')
assert.equal(plan('이번 달 일정',now).days.length,31)
assert.equal(plan('2026-12-15부터 2026-12-18까지 일정',now).days.length,4)
assert.equal(lookup('2월 30일 일정',now,data).state,'보류')
assert.match(lookup('이번 달 “회의” 일정',now,data).text,/1건/)
assert.doesNotMatch(lookup('이번 달 교회 일정',now,data).text,/인스타툰/)
assert.equal(lookup('내일 일정',now,()=>({})).state,'보류')
assert.equal(lookup('오늘 일정 등록해줘',now,data),undefined)
const demo=openOffice(':memory:'),b=officeBot(demo,7)
let i=0
const submit=text=>b.receive({update_id:++i,message:{chat:{type:'private',id:1},from:{id:1},text}})
submit('/start '+b.key);b.heartbeat()
let brief=''
const agent=worker(demo,async prompt=>{brief=prompt;return {state:'완료',text:'예시 대사'}},data)
submit('캘린더에서 2026-12-16 인스타툰 소재 확인하고 인스타툰 만들어서 게시해줘')
await agent.tick()
assert.match(brief,/인스타툰 소재 예시/)
assert.doesNotMatch(brief,/숨김|교회|게시해줘/)
assert.equal(b.rows()[0].state,'확인 대기')
assert.ok(b.notices()[0].msg.reply_markup)
console.log('Date ranges, search, privacy and draft approval OK')
