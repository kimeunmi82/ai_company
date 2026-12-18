import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {openOffice} from './sqlite.mjs'
import {replies,origin} from './pc-replies.mjs'
import {officeBot} from './telegram.mjs'
import {randomUUID} from 'node:crypto'
const db=openOffice(':memory:'),queue=replies(db),bot=officeBot(db,10)
assert.match(origin,/^chrome-extension:\/\/[a-p]{32}$/)
const id='pc-'+randomUUID(),body='테스트🌅'.repeat(1000)
assert.equal(queue.add({id,body}),503)
bot.receive({update_id:1,message:{chat:{type:'private',id:8},from:{id:8},text:'/start '+bot.key}})
assert.equal(queue.add({id,body}),202)
assert.equal(queue.add({id,body}),200)
let sent=[]
const send=async m=>{assert(m.text.length<=4096);sent.push(m.text.split('\n\n').slice(1).join('\n\n'));return {message_id:sent.length}}
await queue.flush(10,9,send);assert(!sent.length)
await assert.rejects(queue.flush(10,8,async()=>{throw Error('offline')}))
await queue.flush(10,8,send)
await replies(db).flush(10,8,send)
assert.equal(sent.join(''),body)
assert.equal(queue.add({id,body}),200)
assert.equal(db.prepare("SELECT length(body) AS n FROM pc_replies").first().n,0)
const source=readFileSync('alex-chrome/alex.js','utf8')
const capture=source.slice(source.indexOf(' async function watch'),source.indexOf(' let field\n'))
for(const mode of ['match','other','no-final','followup']){
 const messages=[]
 let cycle=0
 const user={dataset:{messageAuthorRole:'user'},innerText:'request'}
 const answer={dataset:{messageAuthorRole:'assistant'},innerText:'응답',closest:()=>({querySelector:()=>mode!=='no-final'})}
 const turns=[user,answer]
 if(mode==='followup')turns.push(user,{...answer,innerText:'추가 사적 대화'})
 const ctx={location:new URL('https://chatgpt.com/c/abc'),document:{querySelectorAll:()=>turns,querySelector:()=>cycle<3},chrome:{runtime:{sendMessage:m=>messages.push(m)}},job:id,same:el=>mode!=='other'&&el.innerText==='request',sleep:async()=>{cycle++}}
 await vm.runInNewContext(capture+';watch()',ctx)
 assert.deepEqual(messages.map(m=>m.body),['other','no-final'].includes(mode)?[]:['응답'])
}
console.log('PC answer isolation, completion, owner binding, duplicate, offline retry, long answer and purge OK')
