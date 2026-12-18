import assert from 'node:assert/strict'
import {openOffice} from './sqlite.mjs'
import {live} from './live.mjs'
import {officeBot} from './telegram.mjs'
const db=openOffice(':memory:'),app=live(db),bot=officeBot(db,5)
let idx=0
const msg=(text,id=87,type='private')=>({update_id:++idx,message:{chat:{id,type},from:{id},text}})
const send=(...args)=>bot.receive(msg(...args))
const click=(data,id=87)=>bot.receive({update_id:++idx,callback_query:{data,from:{id},message:{chat:{id,type:'private'}}}})
assert.equal(send('/start'),undefined)
assert.equal(send('/start '+bot.key,87,'group'),undefined)
assert.match(send('/start '+bot.key),/연결 완료/)
assert.equal(send('no',22),undefined)
const first=msg('회의 안내문 초안')
assert.match(bot.receive(first),/#1/)
assert.equal(bot.receive(first),undefined)
assert.equal(app.check().length,1)
app.update(1,'시작')
app.update(1,'확인 대기','초안 A')
const a=bot.notices()[0]
a.ack()
assert.equal(bot.notices().length,0)
const keys=a.msg.reply_markup.inline_keyboard[0].map(b=>b.callback_data)
assert.equal(click(keys[0],55),undefined)
assert.match(click(keys[1]),/수정 요청 기록/)
assert.throws(()=>app.update(1,'완료'))
app.update(1,'확인 대기','초안 B')
assert.match(click(keys[0]),/만료/)
const fresh=bot.notices()[0].msg.reply_markup.inline_keyboard[0][0].callback_data
assert.match(click(fresh),/승인 기록/)
assert.match(click(fresh),/이미 처리/)
app.update(1,'완료','최종본 전달 준비 완료')
const done=bot.notices()[0]
assert.match(done.msg.text,/최종본/);done.ack()
assert.equal(officeBot(db,5).notices().length,0)
assert.equal(officeBot(db,6).rows().length,0)
console.log('Pairing, private owner only, duplicates, approvals, revision checks, notifications and restart OK')

assert.deepEqual(db.prepare('SELECT document,decision FROM tg_history ORDER BY rowid').all().results.map(x=>[x.document,x.decision]),[['초안 A','수정 요청'],['초안 B','승인']])
